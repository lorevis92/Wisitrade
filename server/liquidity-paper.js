// «Prova» di Liquidità: conto finto da 2000 USDT su BTC. Calcoli in shared/paper.js, regole in docs/liquidita.md.
// NON PUÒ INVIARE ORDINI: da bitunix.js si importano solo dati pubblici (nessuna funzione firmata) e questo file non importa mai
// liquidity-orders.js, liquidity-follow.js, live.js o gli exchange. Lo controlla tests/liquidity-paper.test.mjs: non togliere quella prova.
// Tutto in wt_meta, separato dal Reale:
//  liq:pv:acc  { v, run, start, at, pos, net, fees, cash, fund, n, out, old }: conto e posizione aperta in una riga sola. Ogni scrittura vale solo
//              se `v` è ancora quello letto, quindi due modifiche insieme (pagina e controllo) non si sovrascrivono e non si apre due volte;
//  liq:pv:tr:<prova>:<id>  trade chiusi (anche delle prove archiviate) · liq:pv:follow  controllo ogni secondo attivo.
import { klines, positionTiers, fundingHistory } from './bitunix.js'
import { minutes } from './minutes.js'
import { getPairs } from './pairs.js'
import { db, q, getMeta, setMeta } from './db.js'
import { asLiq } from './rate.js'
import { cleanLiqSettings, exitOf, planFor, settleSignal, atrPctBy5, LIQ_PERP, SLIP } from '../shared/liquidity.js'
import { paperQuote, paperOpen, paperStep, paperClose, paperMove, paperAuto, paperPhase, netAt, roundP, PAPER_START, GAP_MS, GHOST_MS, HOW_NAME } from '../shared/paper.js'

const ACC = 'liq:pv:acc', TR = 'liq:pv:tr:', KEY = 'liq:pv:follow', M1 = 60000, WARM = 80 * M1
export const HANDOVER = 600000, MAX_MS = 720000, STALE = 8000
// sostituibili nelle prove; context, atr, slip e notify arrivano da server/liquidity.js
export const P = {
  now: () => Date.now(), sleep: ms => new Promise(r => setTimeout(r, ms)), id: () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  klines, minutes, tiers: positionTiers, funding: fundingHistory, pairs: getPairs, context: null, atr: async () => null, slip: async () => SLIP, notify: async () => {},
}
export class PaperError extends Error { constructor(msg, status = 400) { super(msg); this.status = status } }

// ---------- Conto ----------
const fresh = (now, old = []) => ({ v: '1', run: String(now), start: PAPER_START, at: now, pos: null, net: 0, fees: 0, cash: 0, fund: 0, n: 0, out: null, old })
async function read() {
  const a = await getMeta(ACC)
  if (a) return structuredClone(a)
  await db().from('wt_meta').insert({ key: ACC, value: fresh(P.now()) }) // se l'ha appena creato un altro, vale quello
  return structuredClone(await getMeta(ACC))
}
// scrive solo se nessuno ha cambiato il conto nel frattempo
async function write(a) {
  const was = a.v, next = { ...a, v: `${+was + 1}` }
  const rows = await q(db().from('wt_meta').update({ value: next }).eq('key', ACC).eq('value->>v', was).select('key'))
  if (!rows?.length) return false
  a.v = next.v
  return true
}
async function change(fn) {
  for (let i = 0; i < 8; i++) {
    const a = await read(), r = await fn(a)
    if (await write(a)) return { a, r }
    await P.sleep(40 + i * 40)
  }
  throw new PaperError('Il conto di Prova è occupato: riprova', 409)
}
// posizione chiusa: il risultato entra nel conto insieme alla chiusura, poi la riga passa nello storico (se si interrompe, al prossimo giro)
function settle(a, c, ghost = null) {
  a.pos = null; a.n++; a.net += c.pnl; a.fees += c.fees; a.cash += c.cash; a.fund += c.fund
  a.out = { ...c, run: a.run, ...(ghost ? { gh: 'open', ghost } : {}) }
}
async function flush(a) {
  if (!a.out) return a
  const o = a.out, { error } = await db().from('wt_meta').insert({ key: `${TR}${o.run}:${o.id}`, value: o })
  if (error && !/duplicate/i.test(error.message)) throw new Error(`Database: ${error.message}`)
  return (await change(x => { if (x.out?.id === o.id) x.out = null })).a
}

// ---------- Prezzi ----------
const settings = async () => cleanLiqSettings((await getMeta('liq:settings')) || {})
let fund = { list: [], next: 0, tryAt: 0 }
export const __reset = () => { fund = { list: [], next: 0, tryAt: 0 } } // solo per le prove
// funding: si rilegge solo quando ne scade uno (orario e prezzo veri di Bitunix)
async function fundingNow(now) {
  if (now >= fund.next + 3000 && now >= fund.tryAt) {
    fund.tryAt = now + 10000
    try { const l = await P.funding(LIQ_PERP); if (l.length) fund = { list: l, next: l.at(-1).t + (l.length > 1 ? l.at(-1).t - l.at(-2).t : 8 * 36e5), tryAt: now + 10000 } } catch { /* si riprova */ }
  }
  return fund.list
}
// candele da 1 minuto da dove si era rimasti fino ad adesso; se manca un pezzo si scarica tutto quello che serve anche per l'ATR
async function look(pos) {
  const bars = await P.klines(LIQ_PERP, '1m', 2)
  if (!bars.length) throw new PaperError('Prezzo non disponibile su Bitunix', 502)
  const now = P.now(), funding = await fundingNow(now), gap = !!pos && now - pos.at > GAP_MS
  if (pos && (gap || bars[0].t > pos.bar.t)) {
    const back = await P.minutes(LIQ_PERP, pos.bar.t - WARM, bars[0].t), all = [...back.filter(b => b.t < bars[0].t), ...bars], by5 = atrPctBy5(all), live = await P.atr(LIQ_PERP).catch(() => null)
    // un buco nelle candele non si salta in silenzio: meglio riprovare al giro dopo
    if (bars[0].t > pos.bar.t && all.filter(b => b.t >= pos.bar.t && b.t < bars[0].t).length < (bars[0].t - pos.bar.t) / M1) throw new Error('candele da 1 minuto incomplete')
    return { bars: all, now, funding, gap, atr: t => by5(t) ?? live, price: bars.at(-1).c }
  }
  const v = await P.atr(LIQ_PERP).catch(() => null)
  return { bars, now, funding, gap, atr: () => v, price: bars.at(-1).c }
}
const noise = (a, b) => `${a.stop}|${a.auto.on}|${a.fundT}|${!!a.beAt}` === `${b.stop}|${b.auto.on}|${b.fundT}|${!!b.beAt}`

// ---------- Notifiche ----------
const sideName = s => (s > 0 ? 'LONG' : 'SHORT'), s2 = v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`
const closedNote = c => ({ title: `PROVA · BTC chiuso: ${HOW_NAME[c.how].toLowerCase()}`, body: `${sideName(c.side)} chiuso a ${c.exit.toFixed(1)} · ${s2(c.pnl)} USDT finti${c.R === null ? '' : ` (${s2(c.R)}R)`}.`, tag: `pvend-${c.id}` })
const beNote = t => ({ title: 'PROVA · BTC: pareggio protetto', body: `${sideName(t.side)}: lo stop è a ${t.stop}. Costi compresi non dovresti più perdere. Conto finto.`, tag: `pvbe-${t.id}` })
async function after(a, c) { await flush(a).catch(() => {}); await P.notify(closedNote(c)).catch(() => {}) }
// pareggio protetto dallo stop automatico: si avvisa una volta sola, dopo aver salvato
const wantsNote = t => !t.manual && !t.noted && paperPhase(t) !== 'attesa'

// ---------- Azioni dalla pagina ----------
function stopFor({ side, price, sig, ctx, dec }) {
  const now = P.now(), ok = sig && !sig.outcome && sig.side === side && now - sig.at < 2 * 36e5 && side * (price - sig.stop) > 0 && side * (sig.targets[0].p - price) > 0
  if (ok) return { stop: roundP(sig.stop, dec), why: 'dal segnale', fromSig: true }
  const x = planFor({ zones: ctx.zones, atr: ctx.atr, side, price })
  return { stop: roundP(x.stop, dec), why: x.stopWhy, fromSig: false }
}
async function market(sigId) {
  const [s, pairs, tiers, slip, ctx, sig0] = await Promise.all([settings(), P.pairs(), P.tiers(LIQ_PERP).catch(() => null), P.slip(), P.context(LIQ_PERP), sigId ? getMeta(`liq:sig:${sigId}`) : null])
  const pair = pairs.find(p => p.symbol === LIQ_PERP)
  if (!pair) throw new PaperError('BTC non risulta tra le coppie di Bitunix', 502)
  if (!ctx?.atr) throw new PaperError('Candele non disponibili adesso: riprova', 502)
  // il prezzo si legge per ultimo: è quello d'entrata
  const bars = await P.klines(LIQ_PERP, '1m', 2), bar = bars.at(-1)
  if (!(bar?.c > 0)) throw new PaperError('Prezzo non disponibile su Bitunix', 502)
  const price = bar.c, sig = sig0?.symbol === LIQ_PERP ? settleSignal(sig0, { bars: ctx.bars, price, now: P.now() }) : null, dec = pair.quotePrecision ?? 1
  return { s, sig, price, bar, dec, slip, m: { price, riskPct: s.riskPct, tiers, maxLev: pair.maxLeverage || null, basePrecision: pair.basePrecision, minQty: pair.minQty || 0, slip }, stops: { 1: stopFor({ side: 1, price, sig, ctx, dec }), [-1]: stopFor({ side: -1, price, sig, ctx, dec }) } }
}
const balanceOf = a => a.start + a.net
export async function paperPlan(sigId = null) {
  const [a, k] = await Promise.all([read(), market(sigId)])
  return { ...k.m, balance: balanceOf(a), stops: k.stops, lev: k.s.leverage, sigEnd: k.sig?.outcome || null, busy: !!a.pos, at: P.now() }
}
export async function openPaper({ side, leverage, margin, sigId = null, seen = null }) {
  if (side !== 1 && side !== -1) throw new PaperError('Scegli long o short')
  await flush(await read())
  const k = await market(sigId), st = k.stops[side]
  // si entra con lo stop mostrato; se nel frattempo è cambiato parecchio si fa rivedere, mai un numero non visto
  if (seen > 0) { if (side * (k.price - seen) <= 0 || Math.abs(seen - st.stop) > Math.abs(k.price - st.stop) * 0.25) return { changed: true, stop: st.stop }; st.stop = roundP(seen, k.dec) }
  const { a } = await change(a => {
    if (a.pos) throw new PaperError('Hai già una posizione aperta nella Prova')
    const now = P.now(), quote = paperQuote({ side, lev: +leverage || k.s.leverage, margin: +margin > 0 ? +margin : null }, { ...k.m, stop: st.stop, balance: balanceOf(a) })
    if (quote.blocks.length) throw new PaperError(quote.blocks.join(' · '))
    const sg = k.sig && k.sig.side === side ? k.sig : null
    a.pos = paperOpen(quote, { id: String(now), now, rule: exitOf(k.s), dec: k.dec, slip: k.slip, bar: k.bar, src: sg ? 'segnale' : 'idea', sig: sg && { id: sg.id, kind: sg.kind, grade: sg.grade }, why: st.why })
  })
  return { pos: a.pos }
}
// Ogni modifica parte dalla situazione di adesso: prima si guarda se lo stop è già scattato
async function act(id, fn) {
  const a0 = await read()
  if (!a0.pos || a0.pos.id !== String(id)) throw new PaperError('La posizione non è più aperta', 409)
  const x = await look(a0.pos)
  let ended = null
  const { a } = await change(a => {
    ended = null
    if (!a.pos || a.pos.id !== String(id)) throw new PaperError('La posizione non è più aperta', 409)
    const c = paperStep(a.pos, x.bars, { ...x, now: Math.max(x.now, a.pos.at) })
    if (c) { ended = c; settle(a, c); return }
    ended = fn(a, x)
  })
  if (ended) await after(a, ended)
  return { pos: a.pos, closed: ended }
}
export const movePaper = (id, p) => act(id, (a, x) => { const no = paperMove(a.pos, +p, x.price, x.now); if (no) throw new PaperError(no); return null })
export const autoPaper = id => act(id, (a, x) => { paperAuto(a.pos, x.price, x.atr(x.now), x.now); return null })
export const closePaper = id => act(id, (a, x) => {
  const t = a.pos, c = paperClose(t, x.price, 'me', x.now, SLIP)
  settle(a, c, { pos: t }) // si continua a seguire per dire come sarebbe finita
  return c
})
export async function resetPaper(confirm) {
  if (confirm !== true) throw new PaperError('Serve la conferma')
  await flush(await read())
  return (await change(a => {
    if (a.pos) throw new PaperError('Chiudi prima la posizione aperta')
    const now = P.now(), was = { run: a.run, from: a.at, to: now, start: a.start, net: a.net, cash: a.cash, n: a.n }
    Object.assign(a, fresh(now, [...(a.old || []), ...(a.n ? [was] : [])].slice(-50)), { v: a.v })
  })).a
}

// ---------- Pagina ----------
export async function paperView() {
  const [a0, l] = await Promise.all([read(), getMeta(KEY)]), a = a0.out ? await flush(a0).catch(() => a0) : a0
  const t = a.pos, { out, v, ...acc } = a
  return { ...acc, balance: balanceOf(a), pos: t && { ...t, phase: paperPhase(t), atStop: netAt(t, t.stop) }, fresh: !t || (!!l?.on && P.now() - l.at < STALE) || P.now() - t.openedAt < STALE, at: P.now() }
}
export async function paperTrades(run = null) {
  const a = await read(), id = /^\d+$/.test(run || '') ? run : a.run, out = []
  for (let i = 0; i < 5; i++) {
    const rows = await q(db().from('wt_meta').select('value').like('key', `${TR}${id}:%`).order('key', { ascending: false }).range(i * 1000, i * 1000 + 999))
    out.push(...rows.map(r => r.value))
    if (rows.length < 1000) break
  }
  if (a.out?.run === id && !out.some(t => t.id === a.out.id)) out.unshift(a.out)
  // della posizione seguita «senza di me» alla pagina serve solo l'esito
  return { run: id, start: id === a.run ? a.start : a.old.find(o => o.run === id)?.start ?? PAPER_START, trades: out.map(({ ghost, ...t }) => ({ ...t, ...(ghost ? { ghost: { end: ghost.end || null } } : {}) })) }
}

// ---------- Controllo ogni secondo, anche ad app chiusa ----------
// Stesso meccanismo del Reale, ma con il suo turno (liq:pv:follow) e in coda nelle richieste a Bitunix: posizioni vere e Apertura USA passano prima.
export const runPaper = opt => asLiq('prova', () => loop(opt))
async function loop({ maxMs = MAX_MS, wait = false } = {}) {
  let a = await getMeta(ACC)
  if (!a?.pos) { if (a?.out) await flush(structuredClone(a)); return { skipped: 'nessuna posizione' } }
  const alive = p => p?.on && P.now() - p.at < STALE && P.now() - p.start < HANDOVER
  let prev = await getMeta(KEY)
  for (let i = 0; wait && alive(prev) && i < 6; i++) { await P.sleep(1000); prev = await getMeta(KEY) }
  if (alive(prev)) return { skipped: 'controllo già attivo' }
  const id = P.id(), start = P.now(), out = { id, loops: 0, errors: 0, end: null }
  let mem = null, savedAt = 0, beat = 0
  await setMeta(KEY, { id, start, at: start, on: 1 })
  for (;;) {
    const t0 = P.now()
    try {
      const l = await getMeta(KEY)
      if (l && l.id !== id) { out.end = 'sostituito'; break }
      if (t0 - start > maxMs) { out.end = 'tempo finito'; break }
      a = await read()
      if (!a.pos) { await setMeta(KEY, { id, start, at: t0, on: 0 }); out.end = 'nessuna posizione'; break }
      if (t0 - beat >= 2500) { beat = t0; await setMeta(KEY, { id, start, at: t0, on: 1 }) }
      // tra un salvataggio e l'altro la situazione più fresca è in memoria; se la pagina ha cambiato qualcosa vale il database
      if (mem?.v === a.v) a.pos = structuredClone(mem.pos)
      const was = structuredClone(a.pos), x = await look(a.pos), c = paperStep(a.pos, x.bars, x)
      out.loops++
      if (c) { settle(a, c); if (await write(a)) await after(a, c); mem = null; continue }
      const note = wantsNote(a.pos)
      if (note) a.pos.noted = true
      if (note || !noise(was, a.pos) || x.gap || t0 - savedAt >= 3000) {
        if (await write(a)) { savedAt = t0; mem = { v: a.v, pos: a.pos }; if (note) await P.notify(beNote(a.pos)).catch(() => {}) } else mem = null
      } else mem = { v: a.v, pos: a.pos }
    } catch (e) { out.errors++; out.err = e.message; mem = null }
    await P.sleep(Math.max(50, 1000 - (P.now() - t0)))
  }
  return out
}
// Trade chiusi da me: come sarebbe finita lasciando fare allo stop (candele da 1 minuto, al peggio). Dal giro di Liquidità
export async function paperGhosts(limit = 4) {
  const rows = await q(db().from('wt_meta').select('key, value').like('key', `${TR}%`).eq('value->>gh', 'open').limit(limit)), out = { n: rows.length, done: 0 }
  for (const { key, value } of rows) {
    const t = structuredClone(value), g = t.ghost.pos, now = P.now(), to = Math.min(now, t.closedAt + GHOST_MS)
    const all = await P.minutes(LIQ_PERP, g.bar.t - WARM, to), bars = all.filter(b => b.t >= g.bar.t)
    if (!bars.length) continue
    const by5 = atrPctBy5(all), end = paperStep(g, bars, { atr: by5, funding: await fundingNow(now), now: bars.at(-1).t + M1, gap: true }) || (now - t.closedAt >= GHOST_MS ? paperClose(g, bars.at(-1).c, 'scaduto', to) : null)
    if (end) { t.gh = 'done'; t.ghost = { end: { how: end.how, exit: end.exit, pnl: end.pnl, R: end.R, at: end.closedAt, amb: end.amb } }; out.done++ }
    await setMeta(key, t)
  }
  return out
}
