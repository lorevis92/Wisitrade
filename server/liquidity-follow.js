// Controllo ogni secondo delle posizioni di Liquidità con «Pareggio e segui». Lavora solo se ce n'è almeno una da gestire.
// Parte da /api/cron/tick (ogni minuto), dopo un'apertura e quando si apre la pagina. Ne gira uno solo: `liq:follow` = { id, start,
// at (ultimo giro), ok (ultimo prezzo letto), on (posizioni da gestire) }. Dura al massimo 12 minuti; dopo 10 la chiamata del minuto
// ne prende il posto e il vecchio, che rilegge `liq:follow` a ogni giro, si ferma: nessun buco. Se due si incrociano, ogni modifica
// passa da withOp e rilegge la posizione, quindi lo stop non torna mai indietro.
// Se si interrompe, protegge l'ultimo stop su Bitunix. Le regole dell'uscita sono in shared/liquidity.js (followStep).
import { D, ordersAllowed, withOp, getTrade, managed, gone, watchPos, raiseStop } from './liquidity-orders.js'
import { asLiq, usaBusy } from './rate.js'
import { followStep } from '../shared/liquidity.js'

const KEY = 'liq:follow', FX = 'liq:fx:'
export const HANDOVER = 600000, MAX_MS = 720000, STALE = 8000, STALL = 60000
export const F = { atr: async () => null, busy: usaBusy, sleep: ms => new Promise(r => setTimeout(r, ms)), id: () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` } // atr: da server/liquidity.js, ATR% a 5 minuti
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

  const id = F.id(), start = D.now(), mem = new Map(), miss = new Map(), out = { id, loops: 0, moved: 0, errors: 0, end: null }
  let trades = await D.openTrades(), listAt = D.now(), liveAt = 0, legsAt = D.now(), okAt = D.now(), warned = false
  if (!trades.some(managed)) { if (prev?.on) await D.setMeta(KEY, { ...prev, on: 0 }); return { skipped: 'nessuna posizione da gestire' } }
  await D.setMeta(KEY, { id, start, at: start, ok: prev?.on ? prev.ok : start, on: trades.filter(managed).length })
  if (prev?.on && start - prev.ok > STALL) await stalled(trades, `è rimasto fermo ${Math.round((start - prev.ok) / 60000) || 1} min. Ora è ripartito`)

  for (;;) {
    const t0 = D.now()
    try {
      const l = await D.getMeta(KEY)
      if (l && l.id !== id) { out.end = 'sostituito'; break }
      if (t0 - start > maxMs) { out.end = 'tempo finito'; break } // `on` resta: chi riparte sa che c'era una posizione da seguire
      if (t0 - listAt > 3000) { trades = await D.openTrades(); listAt = t0 }
      const act = trades.filter(managed)
      if (!act.length) { await D.setMeta(KEY, { id, start, at: t0, ok: okAt, on: 0 }); out.end = 'nessuna posizione'; break }
      await D.setMeta(KEY, { id, start, at: t0, ok: okAt, on: act.length })
      out.loops++
      const tick = await limitTime(D.bx.tickers([...new Set(act.map(t => t.perp))]), 4000).catch(() => ({}))
      const seen = act.filter(t => tick[t.perp]?.last > 0)
      if (seen.length === act.length) { okAt = D.now(); warned = false }
      await Promise.all(seen.map(t => one(t, tick[t.perp].last, mem, out)))
      if (D.now() - okAt > STALL && !warned) { warned = true; await stalled(act, 'non riesce a leggere i prezzi da più di un minuto') }
      // chiusure e modifiche fatte su Bitunix: più di rado mentre lavora Apertura USA
      const busy = await F.busy()
      if (D.now() - liveAt > (busy ? 10000 : 5000)) { liveAt = D.now(); const legs = D.now() - legsAt > (busy ? 60000 : 20000); if (legs) legsAt = D.now(); if (await check(act, legs, miss)) listAt = 0 }
    } catch (e) {
      out.errors++; out.err = e.message
      if (D.now() - okAt > STALL && !warned) { warned = true; await stalled(trades.filter(managed), `ha un problema da più di un minuto (${e.message})`).catch(() => {}) }
    }
    await F.sleep(Math.max(50, 1000 - (D.now() - t0)))
  }
  return out
}

async function stalled(trades, what) {
  const l = trades.filter(managed)
  if (l.length) await D.notify({ title: `⚠ Liquidità: controllo fermo`, body: `Il controllo ogni secondo ${what}. Intanto protegge lo stop su Bitunix: ${l.map(t => `${short(t.perp)} ${t.stop}`).join(', ')}.`, tag: 'liqstall', perp: l[0].perp })
}

// Una posizione a un prezzo: aggiorna il prezzo migliore e, se serve, lo stop
async function one(t, price, mem, out) {
  let m = mem.get(t.id)
  if (!m || m.v !== (t.backAt || 0)) { m = { v: t.backAt || 0, st: await D.getMeta(FX + t.id).catch(() => null), fails: 0 }; mem.set(t.id, m) }
  const atr = await F.atr(t.perp).catch(() => null), r = followStep({ side: t.side, be: t.be, target: t.target, exit: t.rule }, m.st, price, atr)
  const { want, ...st } = r
  if (JSON.stringify(st) !== JSON.stringify(m.st)) { m.st = st; await D.setMeta(FX + t.id, st) }
  if (want === null) return
  const dec = (await D.getPairs()).find(p => p.symbol === t.perp)?.quotePrecision ?? 6, k = 10 ** dec
  // arrotondato sempre dal lato che protegge di più il pareggio; il pareggio non si perde per un decimale
  const w = Number((t.side > 0 ? Math.ceil(want * k - 1e-6) / k : Math.floor(want * k + 1e-6) / k).toFixed(dec))
  if (t.side * (w - t.stop) / price * 100 < t.rule.stopStep) return
  const x = await withOp(t.id, () => raiseStop(t.id, w, price)).catch(e => ({ why: e.message }))
  if (x.busy || x.skip) { t.stop = (await getTrade(t.id))?.stop ?? t.stop; return }
  if (x.why) {
    out.errors++
    if (++m.fails === 10) await D.notify({ title: `⚠ ${short(t.perp)}: stop non aggiornato`, body: `Bitunix rifiuta il nuovo stop ${w} (${x.why}). Vale quello di prima, ${t.stop}. Continuo a riprovare.`, tag: `liqmv-${t.id}`, perp: t.perp })
    return
  }
  m.fails = 0
  if (x.ok) out.moved++
  Object.assign(t, (await getTrade(t.id)) || {})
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
