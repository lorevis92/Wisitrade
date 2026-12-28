// Controllo ogni secondo delle posizioni di Liquidità con «Pareggio e segui». Lavora solo se ce n'è almeno una da gestire.
// Parte da /api/cron/tick (ogni minuto), dopo un'apertura e quando si apre la pagina. Ne gira uno solo: `liq:follow` = { id, start,
// at (ultimo giro), ok (ultimo prezzo letto), on (posizioni da gestire) }. Dura al massimo 12 minuti; dopo 10 la chiamata del minuto
// ne prende il posto e il vecchio, che rilegge `liq:follow` a ogni giro, si ferma: nessun buco. Se due si incrociano, ogni modifica
// passa da withOp e rilegge la posizione, quindi lo stop non torna mai indietro.
// Prezzi: flusso in tempo reale di Bitunix (server/liquidity-stream.js), con tutti i massimi e minimi tra un giro e l'altro. Se cade si passa alle
// richieste ogni secondo, con la precedenza delle posizioni, mentre si ricollega; i minuti non visti per intero si riguardano dalla candela chiusa.
// Se si interrompe, protegge l'ultimo stop su Bitunix. Le regole dell'uscita sono in shared/liquidity.js (followStep).
import { D, ordersAllowed, withOp, getTrade, managed, gone, watchPos, raiseStop } from './liquidity-orders.js'
import { asLiq, usaBusy } from './rate.js'
import { heartbeat, mine } from './liquidity-beat.js'
import { createStream } from './liquidity-stream.js'
import { klines, bookPrice } from './bitunix.js'
import { followTicks, riseAt, LIQ_PERP } from '../shared/liquidity.js'

const KEY = 'liq:follow', FX = 'liq:fx:'
export const HANDOVER = 600000, MAX_MS = 720000, STALE = 8000, STALL = 60000, M1 = 60000
// prezzi a richiesta: BTC dal book, che è in tempo reale; altri titoli (posizioni di prima) dal ticker
async function price(perps) {
  const out = {}, rest = perps.filter(p => p !== LIQ_PERP)
  await Promise.all([perps.includes(LIQ_PERP) && bookPrice(LIQ_PERP).then(p => { out[LIQ_PERP] = p }), rest.length && D.bx.tickers(rest).then(x => { for (const p of rest) out[p] = x[p]?.last })])
  return out
}
export const F = { stream: symbols => createStream({ symbols, now: () => D.now() }), klines: p => klines(p, '1m', 15), price, atr: async () => null, busy: usaBusy, sleep: ms => new Promise(r => setTimeout(r, ms)), id: () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` } // atr: da server/liquidity.js, ATR% a 5 minuti
const short = p => p.replace(/USDT$/, '')
const limitTime = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('tempo scaduto')), ms).unref?.())])

export const followState = () => D.getMeta(KEY)
export const runFollow = opt => asLiq('pos', () => follow(opt))

async function follow({ maxMs = MAX_MS, wait = false } = {}) {
  if (!ordersAllowed()) return { off: true }
  if (!(await D.getMeta('liq:pos'))?.length) return { skipped: 'nessuna posizione' }
  let prev = await D.getMeta(KEY)
  const alive = p => p?.on && D.now() - p.at < STALE && D.now() - p.start < HANDOVER
  // appena aperta: se quello attivo si sta fermando si aspetta un attimo e si riparte noi
  for (let i = 0; wait && alive(prev) && i < 6; i++) { await F.sleep(1000); prev = await D.getMeta(KEY) }
  if (alive(prev)) return { skipped: 'controllo già attivo' }

  const id = F.id(), start = D.now(), mem = new Map(), miss = new Map(), out = { id, loops: 0, moved: 0, errors: 0, end: null, via: {} }
  let trades = await D.openTrades(), listAt = D.now(), liveAt = 0, legsAt = D.now(), okAt = D.now(), warned = false, checking = null
  if (!trades.some(managed)) { if (prev?.on) await D.setMeta(KEY, { ...prev, on: 0 }); return { skipped: 'nessuna posizione da gestire' } }
  await D.setMeta(KEY, { id, start, at: start, ok: prev?.on ? prev.ok : start, on: trades.filter(managed).length })
  if (prev?.on && start - prev.ok > STALL) await stalled(trades, `è rimasto fermo ${Math.round((start - prev.ok) / 60000) || 1} min. Ora è ripartito`)
  const perps = () => [...new Set(trades.filter(managed).map(t => t.perp))], minute = t => Math.floor(t / M1) * M1
  let state = { start, ok: prev?.on ? prev.ok : start, on: perps().length, via: null }
  const feed = F.stream(perps()), beating = heartbeat({ key: KEY, id, now: () => D.now(), value: () => state })
  // minuti non seguiti per intero con il flusso: il loro massimo e minimo si leggono dalla candela, appena chiusa
  const holes = new Set([minute(start)]), missed = new Map()
  for (let m = minute(Math.max(prev?.on ? prev.ok : start, start - 10 * M1)); m < start; m += M1) holes.add(m)
  let asking = false, askAt = 0

  try {
    for (;;) {
      const t0 = D.now()
      let act = []
      beating.turn()
      try {
        feed?.poll()
        const l = await D.getMeta(KEY)
        if (l && l.id !== id) { out.end = 'sostituito'; break }
        if (t0 - start > maxMs) { out.end = 'tempo finito'; break } // `on` resta: chi riparte sa che c'era una posizione da seguire
        if (t0 - listAt > 3000) { trades = await D.openTrades(); listAt = t0; feed?.want(perps()) }
        act = trades.filter(managed)
        if (!act.length) { state = { ...state, ok: okAt, on: 0 }; await mine(KEY, id, { ...state, at: t0 }); out.end = 'nessuna posizione'; break }
        const names = perps(), slow = names.filter(p => !feed?.alive(p)), via = slow.length ? 'richieste' : 'flusso'
        state = { start, ok: okAt, on: act.length, via }
        await mine(KEY, id, { ...state, at: t0 })
        out.loops++; out.via[via] = (out.via[via] || 0) + 1
        const got = new Map(names.map(p => [p, feed?.take(p) || []]))
        if (slow.length) {
          holes.add(minute(t0))
          const tick = await limitTime(F.price(slow), 4000).catch(() => ({})), t = D.now()
          for (const p of slow) if (tick[p] > 0) got.get(p).push({ p: tick[p], t, r: t }); else got.set(p, null)
        }
        const seen = act.filter(t => got.get(t.perp))
        if (seen.length === act.length) { okAt = D.now(); warned = false }
        await Promise.all(seen.map(t => one(t, got.get(t.perp), feed?.last(t.perp), missed.get(t.perp) || [], mem, out)))
        missed.clear()
        if (D.now() - okAt > STALL && !warned) { warned = true; await stalled(act, 'non riesce a leggere i prezzi da più di un minuto') }
        const now = D.now(), old = [...holes].filter(m => m < minute(now) && now - minute(now) > 1500)
        if (old.length && !asking && now >= askAt) {
          asking = true; askAt = now + 4000
          Promise.all(names.map(async p => [p, (await F.klines(p)).filter(b => old.includes(b.t))])).then(l => { for (const [p, b] of l) missed.set(p, b); old.forEach(m => holes.delete(m)) }, () => {}).finally(() => { asking = false })
        }
        // chiusure e modifiche fatte su Bitunix: più di rado mentre lavora Apertura USA, e senza fermare il controllo dei prezzi
        const busy = await F.busy()
        for (const m of mem.values()) if (m.gone) { m.gone = false; liveAt = 0 }
        if (!checking && D.now() - liveAt > (busy ? 10000 : 5000)) {
          liveAt = D.now(); const legs = D.now() - legsAt > (busy ? 60000 : 20000); if (legs) legsAt = D.now()
          checking = check(act, legs, miss).then(x => { if (x) listAt = 0 }, e => { out.errors++; out.err = e.message }).finally(() => { checking = null })
        }
      } catch (e) {
        out.errors++; out.err = e.message
        if (D.now() - okAt > STALL && !warned) { warned = true; await stalled(trades.filter(managed), `ha un problema da più di un minuto (${e.message})`).catch(() => {}) }
      }
      const rest = Math.max(50, 1000 - (D.now() - t0)), hot = (s, p) => act.some(t => { const m = mem.get(t.id); return t.perp === s && m?.rise && !m.fails && t.side * (p - m.rise) >= 0 })
      await (feed ? Promise.race([F.sleep(rest), feed.until(hot)]) : F.sleep(rest))
    }
  } finally { beating.stop(); feed?.close(); await checking }
  return out
}

async function stalled(trades, what) {
  const l = trades.filter(managed)
  if (l.length) await D.notify({ title: `⚠ Liquidità: controllo fermo`, body: `Il controllo ogni secondo ${what}. Intanto protegge lo stop su Bitunix: ${l.map(t => `${short(t.perp)} ${t.stop}`).join(', ')}.`, tag: 'liqstall', perp: l[0].perp })
}

// Una posizione con tutti i prezzi arrivati dall'ultimo giro: aggiorna il prezzo migliore e, se serve, lo stop.
// bars = candele chiuse di minuti non visti per intero (mai quello dell'apertura: contiene prezzi di prima)
async function one(t, ticks, last0, bars, mem, out) {
  let m = mem.get(t.id)
  if (!m || m.v !== (t.backAt || 0)) { m = { v: t.backAt || 0, st: await D.getMeta(FX + t.id).catch(() => null), fails: 0, cross: null }; mem.set(t.id, m) }
  const now = D.now(), last = ticks.at(-1)?.p ?? last0
  if (!(last > 0)) return
  const est = bars.filter(b => b.t > Math.max(t.openedAt, t.backAt || 0)).map(b => ({ p: t.side > 0 ? b.h : b.l, t: b.t + M1, est: true }))
  const dec = (await D.getPairs()).find(p => p.symbol === t.perp)?.quotePrecision ?? 6, atr = await F.atr(t.perp).catch(() => null)
  const x = { side: t.side, be: t.be, target: t.target, exit: t.rule, stop: t.stop, dec }, r = followTicks(x, m.st, [...est, ...ticks.filter(k => k.r >= t.openedAt), { p: last, t: now }], atr)
  if (JSON.stringify(r.st) !== JSON.stringify(m.st)) { m.st = r.st; await D.setMeta(FX + t.id, r.st) }
  m.rise = riseAt({ ...x, ...r.st }, atr)
  if (r.w === null) { m.cross = null; return }
  m.cross ||= { cross: r.cross, est: r.est, ...(r.poll ? { poll: true } : {}) }
  // il prezzo del flusso risulta già oltre lo stop nuovo: prima di uscire a mercato si conferma con una richiesta
  const price = t.side * (last - r.w) > 0 ? last : (await F.price([t.perp]).catch(() => ({})))[t.perp] || last
  const y = await withOp(t.id, () => raiseStop(t.id, r.w, price, m.cross), 1500).catch(e => ({ why: e.message }))
  if (y.busy || y.skip) { t.stop = (await getTrade(t.id))?.stop ?? t.stop; return }
  if (y.why) {
    out.errors++
    if (++m.fails === 10) await D.notify({ title: `⚠ ${short(t.perp)}: stop non aggiornato`, body: `Bitunix rifiuta il nuovo stop ${r.w} (${y.why}). Vale quello di prima, ${t.stop}. Continuo a riprovare.`, tag: `liqmv-${t.id}`, perp: t.perp })
    return
  }
  m.fails = 0; m.cross = null
  if (y.gone) { m.gone = true; return } // chiusa dallo stop mentre lo spostavo: si registra subito, senza aspettare il controllo dei 5 secondi
  if (y.ok) out.moved++
  Object.assign(t, (await getTrade(t.id)) || {})
  m.rise = riseAt({ ...x, ...m.st, stop: t.stop }, atr)
}

async function check(act, legs, miss) {
  const live = await D.bx.openPositions()
  let changed = false
  for (const t0 of act) {
    const pos = live.find(p => String(p.positionId) === t0.positionId)
    if (pos) miss.delete(t0.id)
    const n = pos ? 0 : (miss.get(t0.id) || 0) + 1
    if (n) miss.set(t0.id, n)
    const other = pos && (Math.abs(pos.qty - t0.qty) > t0.qty * 1e-6)
    if (!(n >= 2) && !(pos && (legs || other))) continue // chiusa solo dopo due letture di fila senza
    const r = await withOp(t0.id, async () => { const t = await getTrade(t0.id); if (!t || !managed(t)) return; if (n >= 2) await gone(t); else await watchPos(t, pos) }).catch(e => ({ err: e.message }))
    if (!r?.busy) changed = true
  }
  return changed
}
