// Automatico di Liquidità: Spento, Solo registra, Vero (wt_meta `liq:auto`, spento di base). docs/liquidita.md.
// Ogni segnale che passa i filtri delle Regole si decide una volta sola: `liq:au:<id segnale>` (chiave primaria) prima di ogni ordine,
// poi una decisione alla volta per tutte le funzioni (withOp 'auto'). Gli ordini passano da openTrade, con tutte le sue protezioni;
// quello che a mano è un avviso (rischio, giorno, pausa, riserva di Apertura USA) qui ferma l'entrata.
// Solo registra: nessun ordine; il trade finto sta in `liq:sim:*` e si segue su candele da 1 minuto con la stessa uscita.
import { D, LiqError, ordersAllowed, getLiqSettings, preview, openTrade, dayStats, withOp, exitSlip, autoCapital, closeTrade, getTrade } from './liquidity-orders.js'
import { minutes } from './minutes.js'
import { db, q } from './db.js'
import { asLiq } from './rate.js'
import { replaySignal, exitOf, autoWants, KINDS } from '../shared/liquidity.js'

const KEY = 'liq:auto', AU = 'liq:au:', SIM = 'liq:sim:'
export const MODES = { off: 'Spento', record: 'Solo registra', real: 'Vero' }
const short = p => p.replace(/USDT$/, ''), f2 = x => (+x).toFixed(2), sideName = s => (s > 0 ? 'LONG' : 'SHORT')
export const A = { opened: () => {}, minutes, rows: async (prefix, n) => (await q(db().from('wt_meta').select('key, value').like('key', `${prefix}%`).order('key', { ascending: false }).limit(n))).map(r => r.value).filter(Boolean) } // opened: fa partire il controllo ogni secondo (api/index.js)

export const getAuto = async () => { const a = await D.getMeta(KEY); return a && MODES[a.mode] ? a : { mode: 'off', at: null } }
export async function setAuto(mode, confirm) {
  if (!MODES[mode]) throw new LiqError('Scelta non valida')
  if (mode === 'real') {
    if (!ordersAllowed()) throw new LiqError('Ordini veri spenti sul server: servono LIVE_TRADING=on e le chiavi Bitunix')
    if (confirm !== true) throw new LiqError('Serve la conferma')
  }
  const a = { mode, at: D.now() }
  await D.setMeta(KEY, a)
  return a
}
const stats = l => { const c = l.filter(t => t.status === 'closed' && t.R !== null); return { n: l.length, open: l.filter(t => t.status === 'open').length, closed: c.length, R: c.reduce((a, t) => a + t.R, 0), pnl: c.reduce((a, t) => a + (t.pnl || 0), 0), win: c.filter(t => t.R > 0.02).length, from: l.at(-1)?.openedAt || null } }
export const listSims = () => A.rows(SIM, 400)

// Quello che serve per decidere se accendere «Vero»: capitale, rischio, perdita massima del giorno e risultati registrati
export async function autoInfo() {
  const [a, s, sims, trades, st, acc] = await Promise.all([getAuto(), getLiqSettings(), listSims(), D.listTrades(), D.strategyState(), ordersAllowed() ? D.bx.account().catch(() => null) : null])
  const capital = autoCapital(s, acc, st.reserve)
  return { ...a, allowed: ordersAllowed(), equity: acc?.equity ?? null, reserve: st.reserve, capital, set: s.capital, risk: capital === null ? null : capital * s.riskPct / 100, dayLoss: (capital ?? s.capital) * s.dayLossPct / 100, riskPct: s.riskPct, leverage: s.autoLev, max: s.autoMax, sims: stats(sims), real: stats(trades.filter(t => t.auto)) }
}
export async function autoHistory() {
  const [sims, au] = await Promise.all([listSims(), A.rows(AU, 200)])
  return { sims: sims.map(({ x, ...t }) => t), simStats: stats(sims), skipped: au.filter(x => x.result === 'saltato').sort((a, b) => b.at - a.at).slice(0, 100) }
}

const realCapital = async s => { const [acc, st] = await Promise.all([D.bx.account().catch(() => null), D.strategyState()]); return autoCapital(s, acc, st.reserve) }

// Un segnale appena nato. Restituisce la decisione presa, o null se non riguarda l'automatico
// shut = azione USA a borsa chiusa senza avvisi accesi: con «Vero» non si apre niente in silenzio, con «Solo registra» si segna lo stesso
export async function autoSignal(sg, { shut = false } = {}) {
  const { mode } = await getAuto()
  if (mode === 'off') return null
  const s = await getLiqSettings()
  if (!autoWants(s, sg)) return null
  const row = { id: sg.id, perp: sg.symbol, side: sg.side, kind: sg.kind, grade: sg.grade, sigAt: sg.at, at: D.now(), mode, result: 'in corso', why: null, trade: null }
  if (!(await D.insert(AU + sg.id, row))) return null // già deciso: mai due ordini per lo stesso segnale
  let r
  if (shut && mode === 'real') r = { why: 'borsa USA chiusa: pochi scambi', told: true }
  else try { r = await withOp('auto', () => decide(sg, s, mode), 25000); if (r?.busy) r = { why: 'un\'altra decisione era ancora in corso' } } catch (e) { r = { why: e.message, told: e.status === 502 } }
  Object.assign(row, { at: D.now(), result: r.trade ? (mode === 'real' ? 'aperto' : 'registrato') : 'saltato', why: r.why || null, trade: r.trade?.id || null })
  await D.setMeta(AU + sg.id, row)
  if (mode === 'real') {
    const what = `${KINDS[sg.kind].label} ${sideName(sg.side)}, voto ${sg.grade}`
    if (r.trade) { A.opened(); await D.notify({ title: `${short(sg.symbol)}: ${sideName(sg.side)} aperto dall'automatico`, body: `${what}. Entrata ${r.trade.entry}, stop ${r.trade.stop}, rischio ${f2(r.trade.risk)} USDT, ${r.trade.leverage}x.`, tag: `liqauto-${sg.id}`, perp: sg.symbol }) }
    else if (!r.told && !r.limit) await D.notify({ title: `${short(sg.symbol)}: non aperta`, body: `${what}. Motivo: ${row.why}.`, tag: `liqauto-${sg.id}`, perp: sg.symbol })
    if (r.limit) await tellLimit(r.day)
  }
  return row
}
async function decide(sg, s, mode) {
  const sim = mode === 'record', now = D.now(), late = (now - sg.at) / 60000
  if ((await getAuto()).mode !== mode) return { why: 'automatico cambiato nel frattempo' }
  if (late > s.autoLate) return { why: `segnale arrivato in ritardo: ${late.toFixed(1)} minuti dalla chiusura della candela, il massimo è ${s.autoLate}` }
  // limite del giorno e rischio sul capitale vero: quello delle Regole, mai oltre il saldo
  const cap = sim ? s.capital : await realCapital(s)
  if (cap === null) return { why: 'saldo di Bitunix non leggibile' }
  if (cap <= 0) return { why: 'nessun saldo libero per questa sezione su Bitunix' }
  const book = await (sim ? listSims() : D.listTrades()), day = dayStats(book, { ...s, capital: cap }, now), act = book.filter(t => ['open', 'unknown', 'sending'].includes(t.status))
  if (day.over) return { why: `limite di perdita del giorno raggiunto (${f2(day.pnl)} USDT)`, limit: true, day }
  if (day.pauseUntil) return { why: 'pausa dopo due perdite di fila', limit: true, day }
  if (act.some(t => t.perp === sg.symbol)) return { why: 'c\'è già una posizione su questo titolo' }
  if (act.length >= s.autoMax) return { why: `già ${act.length} posizioni aperte, il massimo è ${s.autoMax}` }
  const input = { symbol: sg.symbol, tf: sg.tf, side: sg.side, sigId: sg.id, leverage: s.autoLev }
  // anteprima senza ordini: prezzo di adesso, segnale ancora valido, distanza dall'entrata
  const p = await preview(input, { sim })
  const moved = Math.abs(p.price - sg.entry) / Math.abs(sg.entry - sg.stop) * 100
  if (p.sigEnd) return { why: 'il segnale è già finito' }
  if (moved > s.autoAway) return { why: `il prezzo si è allontanato: ${p.price} invece di ${sg.entry}, il ${Math.round(moved)}% della distanza dello stop` }
  if (!sim) return { trade: (await openTrade(input, { max: s.autoMax })).trade }
  const no = autoStops(p, s, SIM_FREE)
  if (no.length) return { why: no.join(', ') }
  const t = {
    id: `${now}`, sim: true, auto: true, perp: sg.symbol, side: sg.side, status: 'open', openedAt: now, entry: p.price, stop: p.stop, stop0: p.stop, target: p.target, qty: p.qty, margin: p.margin, leverage: p.leverage, risk: p.loss, R: null, pnl: null,
    rule: exitOf(s), slip: await exitSlip(), sigId: sg.id, sig: { kind: sg.kind, grade: sg.grade, advice: sg.advice }, x: null,
  }
  await D.setMeta(`${SIM}${now}:${sg.symbol}`, t)
  return { trade: t }
}
// quello che ferma un'entrata automatica. Con i filtri allargati da te (voto C o anche non convenienti) R:R e «meglio stare fuori» non fermano
const SIM_FREE = ['spento', 'saldo', 'posizione', 'giorno', 'pausa', 'riserva'] // riguardano il conto vero, non la registrazione
export const autoStops = (p, s, skip = []) => [...p.blocks, ...p.warnings.filter(w => !((!s.autoGood && w.code === 'rr') || ((!s.autoGood || s.autoGrade === 'C') && w.code === 'contro')))].filter(x => !skip.includes(x.code)).map(x => x.text)

D.autoStops = autoStops

// Avviso unico per ogni fermata: un giorno o una pausa
async function tellLimit(day) {
  const k = day.over ? `giorno:${day.date}` : `pausa:${day.pauseUntil}`
  if ((await D.getMeta('liq:autostop'))?.k === k) return
  await D.setMeta('liq:autostop', { k, at: D.now() })
  await D.notify({ title: 'Automatico fermato dai limiti', body: day.over ? `Perdita del giorno: ${f2(day.pnl)} USDT su ${f2(-day.limit)}. Niente nuove entrate fino a domani. Le posizioni aperte restano gestite.` : `Due perdite di fila: niente nuove entrate per ${Math.ceil((day.pauseUntil - D.now()) / 60000)} minuti. Le posizioni aperte restano gestite.`, tag: 'liqautostop' })
}
// Ogni minuto: limiti raggiunti (solo Vero) e trade registrati ancora aperti
export async function autoTick() {
  const { mode } = await getAuto(), s = await getLiqSettings(), out = {}
  if (mode === 'real') { const cap = await asLiq('pos', () => realCapital(s)), day = dayStats(await D.listTrades(), { ...s, capital: cap > 0 ? cap : s.capital }, D.now()); if (day.over || day.pauseUntil) { out.limit = true; await tellLimit(day) } }
  for (const t of (await listSims()).filter(x => x.status === 'open')) try {
    const at = Math.floor(t.openedAt / 60000) * 60000, from = Math.max(t.x?.at || 0, at) - 80 * 60000
    const bars = await A.minutes(t.perp, from, D.now()), x = replaySignal({ side: t.side, entry: t.entry, stop: t.stop0, targets: [{ p: t.target }], at }, bars, { exit: t.rule, tight: t.rule, slip: t.slip }, t.x)
    t.x = x; t.stop = x.n.stop
    if (x.n.R !== null) Object.assign(t, { status: 'closed', R: x.n.R, pnl: x.n.R * t.risk, reason: { stop: 'stop', pareggio: 'pareggio', segue: 'stop che segue', scaduto: 'scaduto dopo 48 ore' }[x.n.how], amb: !!x.n.amb, closedAt: x.n.end + 60000, x: null })
    await D.setMeta(`${SIM}${t.id}:${t.perp}`, t)
  } catch (e) { (out.errors ||= []).push(`${t.perp}: ${e.message}`) }
  return out
}
// «Chiudi tutto»: solo le posizioni di questa sezione. L'automatico non cambia.
export async function closeAll() {
  if (!ordersAllowed()) throw new LiqError('Ordini veri disattivati', 403)
  const open = (await D.listTrades()).filter(t => ['open', 'unknown', 'sending'].includes(t.status)), out = { closed: 0, failed: [] }
  await Promise.all(open.map(async t => { try { await closeTrade(t.id); out.closed++ } catch (e) { if ((await getTrade(t.id))?.status === 'closed') out.closed++; else out.failed.push(`${short(t.perp)}: ${e.message}`) } }))
  return out
}
