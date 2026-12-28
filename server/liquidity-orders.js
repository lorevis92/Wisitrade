// Ordini della sezione Liquidità (Bitunix): apre e chiude Lorenzo dalla pagina, oppure l'automatico su «Vero» (server/liquidity-auto.js). Regole in docs/liquidita.md. Non toglierle:
//  - solo con il codice di controllo (rotte in api/index.js) o dall'automatico acceso con conferma, sempre con LIVE_TRADING=on e le chiavi Bitunix;
//  - separati da Apertura USA: si salvano in wt_meta `liq:tr:<ora>`, mai in wt_positions; clientId con prefisso 'wl' (non 'wt'),
//    quindi per la strategia sono posizioni non sue e non le tocca (server/live.js, regola 1); i loro positionId stanno in
//    `liq:pos`, così la strategia non li conta nemmeno nel limite di posizioni. Qui si toccano solo posizioni registrate qui;
//  - margine isolato impostato e riletto; una posizione per titolo; niente se sul titolo c'è già una posizione o un ordine;
//  - un solo ordine alla volta per titolo (prenotazione `liq:claim:<titolo>`, chiave primaria): un doppio tocco non apre due volte;
//  - stop e target DENTRO l'ordine e riletti dopo: se lo stop non risulta attivo si prova una volta a metterlo, altrimenti si
//    chiude subito e si avvisa. Lo stop si ricontrolla ogni minuto (guard);
//  - stop mai oltre la liquidazione; dopo l'entrata lo stop si può solo avvicinare;
//  - uscita «Pareggio e segui» (t.rule, server/liquidity-follow.js): il target non va su Bitunix; lo stop esistente si modifica, mai
//    cancellato, e si rilegge. Ogni operazione su una posizione prende prima `liq:op:<id>`: due controlli non la toccano insieme;
//  - modifiche fatte direttamente su Bitunix: la posizione è «presa in mano» (t.hand), l'app smette di gestirla. Se manca lo stop si
//    rimette sempre, anche lì;
//  - i limiti (rischio, perdita del giorno, pausa, suggerimento contrario) avvisano e chiedono una seconda conferma: non bloccano,
//    tranne la perdita del giorno se l'opzione «blocco» è accesa.
import * as bx from './bitunix.js'
import { ensureIsolated, closeOurs, LiveSkip } from './live.js'
import { db, q, getMeta, setMeta } from './db.js'
import { getCapital } from './capital.js'
import { getPairs } from './pairs.js'
import { nyInfo } from './session.js'
import { bitunix } from './exchanges/bitunix.js'
import { ASSET_MAP } from '../shared/assets.js'
import { settingsFor, isTradingDay, tierFor, liqPriceOf } from '../shared/opening.js'
import { ENTRY_UNTIL } from '../shared/engine.js'
import { cleanLiqSettings, planFor, netRR, settleSignal, exitOf, bePrice, exitPhase, riseAt, addLag, CASHBACK, FEE, SLIP, KINDS, ADVICE, LIQ_PERP, upnlOf } from '../shared/liquidity.js'

export class LiqError extends Error { constructor(msg, status = 400, extra = {}) { super(msg); this.status = status; this.extra = extra } }
export const LIQ_PREFIX = 'wl'
const TR = 'liq:tr:', NOAPI = 'liq:noapi'
const LIQ_FEE = 0.1 // commissione di liquidazione stimata, come nella strategia

// Dipendenze sostituibili nelle prove (tests/liquidity-orders.test.mjs)
export const D = {
  only: LIQ_PERP, // unico titolo su cui si apre; le posizioni già aperte su altri titoli si gestiscono fino alla chiusura
  bx, getPairs, getMeta, setMeta, now: () => Date.now(), wait: ms => new Promise(r => setTimeout(r, ms)), nyInfo: () => nyInfo(),
  autoStops: null, context: null, atr: async () => null, notify: async () => {}, // da server/liquidity.js: zone del titolo e notifiche
  insert: async (key, value) => !(await db().from('wt_meta').insert({ key, value })).error,
  remove: key => q(db().from('wt_meta').delete().eq('key', key)),
  listTrades: async () => (await q(db().from('wt_meta').select('key, value').like('key', `${TR}%`).order('key', { ascending: false }).limit(400))).map(r => r.value).filter(Boolean),
  openTrades: async () => (await q(db().from('wt_meta').select('key, value').like('key', `${TR}%`).eq('value->>status', 'open'))).map(r => r.value),
  recentSignal: async perp => (await q(db().from('wt_meta').select('value').like('key', `liq:sig:%:${perp}:%`).order('key', { ascending: false }).limit(1)))[0]?.value || null,
  strategyState,
}
export const ordersAllowed = () => process.env.LIVE_TRADING === 'on' && D.bx.hasKeys()
const save = t => D.setMeta(TR + t.id, t)
export const saveTrade = save
export const getTrade = id => D.getMeta(TR + id)
// Una sola operazione alla volta su ogni posizione (pagina, controllo ogni secondo, controllo ogni minuto). wait = quanto aspettare il turno
export async function withOp(id, fn, wait = 0) {
  const key = `liq:op:${id}`
  for (const end = D.now() + wait; ;) {
    if (await D.insert(key, { at: D.now() })) break
    const old = await D.getMeta(key)
    if (old && D.now() - old.at > 60000) { await D.remove(key); continue } // rimasta da una funzione interrotta
    if (D.now() >= end) return { busy: true }
    await D.wait(300)
  }
  try { return await fn() } finally { await D.remove(key).catch(() => {}) }
}
const turn = async (id, fn) => { const r = await withOp(id, fn, 12000); if (r?.busy) throw new LiqError('L\'app sta aggiornando questa posizione: riprova tra un attimo', 409); return r }
const short = p => p.replace(/USDT$/, '')
const sideName = s => (s > 0 ? 'LONG' : 'SHORT')
const f2 = x => (+x).toFixed(2)
const roundTo = (x, prec) => (prec !== null && prec !== undefined ? Number(x.toFixed(prec)) : Number(x.toPrecision(7)))
const DAY_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' })
export const liqDay = t => DAY_FMT.format(new Date(t))
export const getLiqSettings = async () => cleanLiqSettings((await D.getMeta('liq:settings')) || {})

// Apertura USA su Bitunix: titoli, capitale dedicato non impegnato, posizioni aperte (sola lettura)
async function strategyState() {
  const [acc, open, ded] = await Promise.all([
    q(db().from('wt_accounts').select('enabled, settings').eq('mode', 'live').maybeSingle()),
    q(db().from('wt_positions').select('symbol, margin').eq('mode', 'live').eq('status', 'open')),
    getCapital('live').catch(() => null),
  ])
  const s = acc ? settingsFor('live', acc.settings) : null
  const used = open.reduce((x, p) => x + (+p.margin || 0), 0)
  return {
    perps: new Set((acc?.enabled ? s?.symbols || [] : []).map(x => ASSET_MAP[x]?.perp).filter(Boolean)),
    reserve: acc?.enabled && s?.capitalMode === 'dedicated' && ded?.current > 0 ? Math.max(0, ded.current - used) : 0,
  }
}
// Titoli che Bitunix non lascia operare via API: dalle coppie, o perché ha rifiutato un ordine negli ultimi 7 giorni
export async function apiBlocked() {
  const [pairs, marks] = await Promise.all([D.getPairs(), D.getMeta(NOAPI)])
  const out = {}
  for (const p of pairs) if (p.api === false) out[p.symbol] = 'Bitunix non accetta ordini via API su questo titolo'
  for (const [k, at] of Object.entries(marks || {})) if (D.now() - at < 7 * 864e5) out[k] = 'Bitunix ha rifiutato un ordine via API su questo titolo negli ultimi 7 giorni'
  return out
}

// Risultato di oggi e pausa dopo due perdite di fila (trade chiusi di questa sezione). Il giorno conta tutto. La pausa conta solo le
// perdite vere, oltre 0,25R: i pareggi (tra −0,25R e +0,25R) non contano e non interrompono la fila; un guadagno la azzera
export function dayStats(trades, s, now) {
  const closed = trades.filter(t => t.status === 'closed').sort((a, b) => b.closedAt - a.closedAt), today = liqDay(now)
  const pnl = closed.filter(t => liqDay(t.closedAt) === today).reduce((x, t) => x + (t.pnl || 0), 0)
  const r = t => (Number.isFinite(t.R) ? t.R : Math.sign(t.pnl || 0)), seq = closed.filter(t => Math.abs(r(t)) > 0.25)
  const until = seq.length > 1 && r(seq[0]) < 0 && r(seq[1]) < 0 && s.pauseMin > 0 ? seq[0].closedAt + s.pauseMin * 60000 : 0
  const limit = s.capital * s.dayLossPct / 100
  return { pnl, limit, over: pnl <= -limit, pauseUntil: until > now ? until : null, date: today, n: closed.filter(t => liqDay(t.closedAt) === today).length }
}
// Capitale dell'automatico: quello delle Regole, mai oltre il saldo vero di Bitunix tolti i fondi dedicati ad Apertura USA
export const autoCapital = (s, acc, reserve = 0) => (acc ? Math.max(0, Math.min(s.capital, acc.equity - reserve)) : null)

// ---------- Anteprima: tutti i numeri prima della conferma ----------
// stop e target: quelli scelti da te se ci sono, altrimenti quelli dell'app per il lato scelto, ricalcolati adesso.
// auto = chiamata dell'automatico (server/liquidity-auto.js), mai dalla pagina: { sim } o { max }
export async function preview(input, auto = null) {
  const perp = String(input.symbol || '').toUpperCase(), side = input.side === -1 ? -1 : input.side === 1 ? 1 : 0
  if (!/^[A-Z0-9]{2,24}$/.test(perp) || !side) throw new LiqError('Ordine non valido')
  if (D.only && perp !== D.only) throw new LiqError(`La sezione apre solo su ${short(D.only)}`)
  const allowed = ordersAllowed()
  const chosen = v => (Number.isFinite(+v) && +v > 0 ? +v : null)
  const uStop = chosen(input.stop), uTarget = chosen(input.target)
  const [s, pairs, blockedApi, tiers, tick, st, trades, sigIn, recent, acc] = await Promise.all([
    getLiqSettings(), D.getPairs(), apiBlocked(), D.bx.positionTiers(perp).catch(() => null), D.bx.tickers([perp]), D.strategyState(), D.listTrades(),
    input.sigId ? D.getMeta(`liq:sig:${input.sigId}`) : null, D.recentSignal(perp).catch(() => null),
    allowed ? D.bx.account().catch(() => null) : null,
  ])
  const pair = pairs.find(p => p.symbol === perp)
  const blocks = [], warnings = []
  const block = (code, text) => blocks.push({ code, text }), warn = (code, text) => warnings.push({ code, text })
  if (!pair) throw new LiqError(`${perp} non è una coppia aperta su Bitunix`)
  const price = tick[perp]?.last || tick[perp]?.mark
  if (!(price > 0)) throw new LiqError('Prezzo non disponibile su Bitunix')
  const sig = sigIn && sigIn.symbol === perp ? sigIn : null
  // un segnale finito (stop o target già toccati, o scaduto) non si propone più: stop e target si ricalcolano sul prezzo attuale
  let ctx = null, seen0 = sig && settleSignal(sig, { price, now: D.now() })
  if (sig && !seen0.outcome) { ctx = await D.context(perp, input.tf).catch(() => null); if (ctx?.bars) seen0 = settleSignal(sig, { bars: ctx.bars, price, now: D.now() }) }
  const ended = seen0?.outcome || null, liveSig = ended ? null : sig
  if (auto && !liveSig) throw new LiqError('Il segnale è già finito')
  if (auto?.max && trades.filter(t => ['open', 'unknown', 'sending'].includes(t.status)).length >= auto.max) block('massimo', `Già ${auto.max} posizioni aperte`)
  const usable = liveSig && sig.side === side && D.now() - sig.at < 2 * 3600000 && side * (price - sig.stop) > 0 && side * (sig.targets[0].p - price) > 0

  let plan = null
  if (usable) plan = { stop: sig.stop, stopWhy: 'dal segnale', targets: sig.targets }
  else if (!uStop || !uTarget) {
    ctx ||= await D.context(perp, input.tf)
    if (!ctx?.atr) throw new LiqError('Candele non disponibili: indica tu stop e target')
    plan = planFor({ zones: ctx.zones, atr: ctx.atr, side, price })
  }
  const dec = pair.quotePrecision
  const stop = roundTo(uStop ?? plan.stop, dec), target = roundTo(uTarget ?? plan.targets[0].p, dec)
  const lev = Math.round(+input.leverage) || s.leverage
  if (!(lev >= 1)) throw new LiqError('Leva non valida')

  const c = (FEE + SLIP) / 100
  const okStop = side * (price - stop) > 0, okTarget = side * (target - price) > 0
  if (!okStop) block('stop', `Lo stop deve stare ${side > 0 ? 'sotto' : 'sopra'} il prezzo`)
  if (!okTarget) block('target', `Il target deve stare ${side > 0 ? 'sopra' : 'sotto'} il prezzo`)
  const lossUnit = Math.abs(price - stop) + (price + stop) * c
  const cap = auto ? autoCapital(s, acc, st.reserve) ?? s.capital : s.capital
  const riskUsd = cap * s.riskPct / 100
  const free = acc ? Math.max(0, acc.available) : null
  const adviceMargin = okStop ? Math.floor(riskUsd / lossUnit * price / lev * 100) / 100 : null
  const margin = input.margin === undefined || input.margin === null || input.margin === '' ? adviceMargin || 0 : +input.margin
  if (!(margin > 0 && margin < 1e6)) block('margine', 'Margine non valido')
  const qty = D.bx.roundQty(margin * lev / price, pair.basePrecision) || 0
  const notional = qty * price, usedMargin = notional / lev
  if (qty <= 0 || qty < (pair.minQty || 0)) block('minimo', `Posizione sotto il minimo di Bitunix (${pair.minQty} ${short(perp)}, circa ${f2(pair.minQty * price / lev)} USDT di margine a ${lev}x)`)
  const risk = tierFor({ tiers, maxLev: pair.maxLeverage }, notional)
  const maxLev = risk?.maxLev || pair.maxLeverage || null
  if (maxLev && lev > maxLev) block('leva', `Leva ${lev}x oltre il massimo di Bitunix (${maxLev}x)`)
  const liq = qty > 0 ? liqPriceOf({ side, entry: price, qty, margin: usedMargin }, risk?.mmr ?? 0.01, LIQ_FEE) : null
  if (okStop && liq && side * (stop - liq) <= 0) block('liquidazione', `Lo stop è oltre il prezzo di liquidazione (${roundTo(liq, dec)}): abbassa la leva`)
  const loss = qty * lossUnit, gain = qty * (Math.abs(target - price) - (price + target) * c), rr = okStop && okTarget ? netRR(price, stop, target) : null
  const day = dayStats(trades, s, D.now())

  // blocchi veri: solo quello che l'exchange o le protezioni non permettono
  if (!allowed) block('spento', 'Ordini veri disattivati: servono LIVE_TRADING=on e le chiavi Bitunix')
  if (blockedApi[perp]) block('api', `${blockedApi[perp]}: qui solo avvisi`)
  if (trades.some(t => t.perp === perp && ['open', 'unknown', 'sending'].includes(t.status))) block('posizione', 'Hai già una posizione della sezione su questo titolo')
  if (allowed && !acc) block('saldo', 'Saldo di Bitunix non leggibile adesso: riprova')
  if (free !== null && usedMargin > free) block('saldo', `Margine oltre il saldo disponibile (${f2(free)} USDT)`)
  const ny = D.nyInfo()
  if (st.perps.has(perp) && isTradingDay(ny.date, ny.isWeekday) && ny.minutes >= 565 && ny.minutes <= ENTRY_UNTIL) block('apertura', 'Dalle 9:25 alle 10:00 di New York questo titolo è riservato ad Apertura USA')
  if (day.over && s.dayBlock) block('giorno', `Limite di perdita del giorno raggiunto (${f2(day.pnl)} USDT su ${f2(-day.limit)}): il blocco è acceso`)
  // avvisi: seconda conferma, poi si può procedere
  if (loss > riskUsd * 1.02) warn('rischio', `Rischi ${f2(loss)} USDT (${f2(loss / s.capital * 100)}% del capitale): il tuo limite è ${f2(riskUsd)} USDT (${s.riskPct}%)`)
  if (day.over && !s.dayBlock) warn('giorno', `Oggi sei a ${f2(day.pnl)} USDT: hai raggiunto il limite di perdita del giorno (${f2(day.limit)} USDT)`)
  if (day.pauseUntil) warn('pausa', `Due perdite di fila: pausa ancora per ${Math.ceil((day.pauseUntil - D.now()) / 60000)} minuti`)
  if (rr !== null && rr < s.minRR) warn('rr', `R:R netto ${f2(rr)}, sotto ${s.minRR}: costi e distanza dello stop pesano troppo`)
  const ref = liveSig || (recent && !(ended && recent.id === sig.id) && D.now() - recent.t < 3600000 && !settleSignal(recent, { bars: ctx?.bars, price, now: D.now() }).outcome ? recent : null)
  if (ref) {
    const dir = ref.advice === 'long' ? 1 : ref.advice === 'short' ? -1 : 0
    if (dir ? dir !== side : (liveSig || ref.side !== side)) warn('contro', `Vai contro il suggerimento dell'app: «${ADVICE[ref.advice]}» (${KINDS[ref.kind].label}, voto ${ref.grade}). ${ref.reason}`)
  }
  if (free !== null && usedMargin <= free && usedMargin > free - st.reserve) warn('riserva', `Usi fondi che Apertura USA tiene come capitale dedicato (${f2(st.reserve)} USDT)`)
  const seen = chosen(input.seenPrice)
  if (seen && okStop && Math.abs(price - seen) > 0.25 * Math.abs(price - stop)) warn('prezzo', `Il prezzo si è mosso da ${seen} a ${price} mentre confermavi: rileggi i numeri`)
  return {
    symbol: perp, side, price, stop, target, stopAuto: !uStop, targetAuto: !uTarget, stopWhy: uStop ? 'scelto da te' : plan.stopWhy, targetWhy: uTarget ? 'scelto da te' : plan.targets[0].why,
    leverage: lev, maxLev, margin: usedMargin, marginAsked: margin, qty, notional, loss, lossPct: loss / cap * 100, gain, fees: qty * (price + stop) * FEE / 100, rr, liq, adviceMargin, riskUsd, free,
    blocks, warnings, day, capital: cap, rule: s.exitOn || auto ? exitOf(s) : null, be: bePrice(side, price), dec, tick: 10 ** -(dec ?? 2), sigId: liveSig ? input.sigId : null, sigEnd: ended, sig: ref ? { kind: ref.kind, grade: ref.grade, advice: ref.advice } : null, at: D.now(),
  }
}

// ---------- Apertura ----------
async function claim(perp) {
  const key = `liq:claim:${perp}`, val = { at: D.now() }
  if (await D.insert(key, val)) return key
  const old = await D.getMeta(key)
  if (old && D.now() - old.at < 120000) return null
  await D.remove(key)
  return (await D.insert(key, val)) ? key : null
}
export async function openTrade(input, auto = null) {
  if (!ordersAllowed()) throw new LiqError('Ordini veri disattivati: servono LIVE_TRADING=on e le chiavi Bitunix', 403)
  const perp = String(input.symbol || '').toUpperCase()
  const key = await claim(perp)
  if (!key) throw new LiqError('Un ordine su questo titolo è già in corso: niente doppia apertura', 409)
  try { return await doOpen(perp, input, auto) } finally { await D.remove(key).catch(() => {}) }
}
async function doOpen(perp, input, auto) {
  const p = await preview(input, auto) // prezzo, stop, target e R:R ricalcolati adesso
  if (p.blocks.length) throw new LiqError(p.blocks.map(b => b.text).join(' · '), 400, { preview: p })
  // in automatico nessuno può confermare: gli avvisi fermano l'entrata
  if (auto) { const no = D.autoStops(p, await getLiqSettings()); if (p.sigEnd) no.unshift('Il segnale è già finito'); if (no.length) throw new LiqError(no.join(' · ')) }
  else {
  const ack = new Set(Array.isArray(input.ack) ? input.ack : [])
  if (p.warnings.some(w => !ack.has(w.code))) return { needConfirm: true, preview: p }
  }
  const { side, qty, stop, target, leverage } = p
  const [before, orders] = await Promise.all([D.bx.openPositions(perp), D.bx.pendingOrders(perp)])
  if (before.length) throw new LiqError('Su questo titolo c\'è già una posizione aperta su Bitunix')
  if (orders.length) throw new LiqError('Su questo titolo c\'è già un ordine in attesa su Bitunix')
  try { await ensureIsolated(D.bx, perp, leverage) } catch (e) { throw new LiqError(e instanceof LiveSkip ? e.message : `Margine o leva non impostabili: ${e.message}`) }

  const sentAt = D.now()
  const t = {
    id: String(sentAt), auto: !!auto, perp, side, leverage, qty, margin: p.margin, priceAtSend: p.price, entry: p.price, stop, stop0: stop, target, risk: p.loss, capital: p.capital, rr: p.rr,
    clientId: `${LIQ_PREFIX}${sentAt.toString(36)}`, openedAt: sentAt, status: 'sending', sigId: p.sigId, sig: p.sig, warnings: p.warnings.map(w => w.code), moves: [], rule: p.rule, slip: p.rule ? await exitSlip() : null, // l'uscita vale con i valori di adesso, anche se poi le Regole cambiano
  }
  await save(t) // registrato prima di inviare: qualunque cosa succeda dopo, il controllo ogni minuto lo ritrova
  let sendErr = null
  try { t.orderId = String((await D.bx.openMarket({ symbol: perp, side, qty, clientId: t.clientId, slPrice: stop, ...(t.rule ? {} : { tpPrice: target }) }))?.orderId || '') || null } catch (e) { sendErr = e }
  if (sendErr && bitunix.isApiReject(sendErr.message)) await D.setMeta(NOAPI, { ...((await D.getMeta(NOAPI)) || {}), [perp]: D.now() }).catch(() => {})
  // la posizione nata dall'ordine (si cerca anche dopo un errore: la risposta può perdersi con l'ordine già eseguito)
  const pos = await findNew(t, sendErr ? 4 : 8)
  if (!pos) {
    // rifiuto chiaro di Bitunix (non un errore 5xx o di rete, dopo i quali l'ordine può comunque essere partito)
    if (sendErr && /^Bitunix \/api\S*: (?!5\d\d$)/.test(sendErr.message)) { Object.assign(t, { status: 'failed', note: sendErr.message }); await save(t); throw new LiqError(`Ordine rifiutato: ${sendErr.message}`, 502) }
    Object.assign(t, { status: 'unknown', note: sendErr?.message || 'posizione non trovata dopo l\'ordine' }); await save(t)
    await D.notify({ title: `⚠ ${short(perp)}: controlla Bitunix`, body: 'Ordine inviato ma non vedo ancora la posizione. Lo stop è dentro l\'ordine; ricontrollo ogni minuto.', tag: `liqerr-${perp}`, perp })
    throw new LiqError('Ordine inviato ma la posizione non si vede ancora: controlla su Bitunix. L\'app ricontrolla ogni minuto.', 502)
  }
  return { trade: await turn(t.id, () => adopt(t, pos)) }
}
// Slittamento medio d'uscita in % per il pareggio netto: ultimi 30 stop veri della sezione (almeno 5), altrimenti quello misurato
// nel Reale di Apertura USA su Bitunix per lo stesso tipo d'uscita. Mai sotto quello prudente della sezione.
export async function exitSlip() {
  const own = (await D.listTrades().catch(() => [])).filter(t => t.status === 'closed' && t.final && t.rule && Object.values(STOP_NAME).includes(t.reason) && t.exit > 0).slice(0, 30)
  const avg = own.length >= 5 ? own.reduce((a, t) => a + t.side * (t.stop - t.exit) / t.stop * 100, 0) / own.length : null
  const usa = avg === null ? (await D.getMeta('liveslip').catch(() => null))?.values?.segue : null
  return Math.max(SLIP, avg ?? (usa?.src === 'vivo' ? usa.pct : 0))
}
// Pareggio netto dal prezzo d'entrata e dalla commissione d'entrata veri (se Bitunix non la dà ancora, quella normale)
export function setBe(t, pos) {
  const paid = Math.abs(+pos?.raw?.fee || 0) / (t.qty * t.entry) * 100
  t.feePct = paid > 0.001 && paid < 0.3 ? paid : t.feePct || FEE
  t.be = bePrice(t.side, t.entry, t.feePct, t.slip ?? SLIP)
}
async function findNew(t, tries) {
  for (let i = 0; i < tries; i++) {
    if (i) await D.wait(350)
    const list = (await D.bx.openPositions(t.perp).catch(() => [])).filter(x => x.side === t.side && (!x.ctime || x.ctime >= t.openedAt - 2000))
    if (list.length === 1) return list[0]
  }
  return null
}
const track = async (id, on) => { const l = ((await D.getMeta('liq:pos')) || []).filter(x => x !== id); await D.setMeta('liq:pos', on ? [...l, id].slice(-50) : l) }

// Posizione riconosciuta: si registra e si verificano margine isolato, stop, liquidazione e target
async function adopt(t, pos) {
  Object.assign(t, { status: 'open', positionId: String(pos.positionId), qty: pos.qty || t.qty, entry: pos.entry || t.priceAtSend, liqPrice: pos.liqPrice, fillAt: pos.ctime || D.now(), note: null, lev0: pos.leverage || null })
  if (t.rule) setBe(t, pos)
  await save(t); await track(t.positionId, true)
  if (pos.marginMode && pos.marginMode !== 'ISOLATION') return emergency(t, `la posizione risultava in margine ${pos.marginMode}`)
  const legs = await ensureLegs(t, 4)
  if (!legs.sl) return emergency(t, `lo stop non è attivo su Bitunix (${legs.why})`)
  if (t.liqPrice && t.side * (t.stop - t.liqPrice) <= 0) return emergency(t, 'lo stop era oltre il prezzo di liquidazione vero')
  t.stop = legs.sl; t.slId = legs.slId
  t.slCheck = { at: D.now(), state: 'ok', sl: legs.sl, tp: legs.tp }
  await save(t)
  if (!legs.tp && !t.rule) await D.notify({ title: `⚠ ${short(t.perp)}: target non attivo`, body: `Lo stop c'è, il target a ${t.target} no: mettilo dalla pagina o su Bitunix.`, tag: `liqtp-${t.id}`, perp: t.perp })
  return t
}
// Legge stop e target attivi; quello che manca si rimette una volta e si rilegge. Con «Pareggio e segui» il target su Bitunix non serve
async function ensureLegs(t, tries = 2) {
  let sl = null, tp = null, slId = null, nSl = 0, why = 'non trovato', read = false
  const need = !t.rule
  const load = async n => {
    for (let i = 0; i < n; i++) {
      if (i) await D.wait(400)
      try {
        const l = await D.bx.pendingTpsl(t.perp, t.positionId), s = l.filter(x => x.sl)
        read = true; sl = s[0]?.sl ?? null; slId = s[0]?.id ?? null; nSl = s.length; tp = l.find(x => x.tp)?.tp ?? null
        if (sl && (tp || !need)) return
      } catch (e) { why = `non leggibile: ${e.message}` }
    }
  }
  const out = x => ({ sl, tp, slId, nSl, read, why, ...x })
  await load(tries)
  if (sl && (tp || !need)) return out()
  // non leggibile: non si aggiunge niente alla cieca (sarebbe un doppione). All'apertura vale come stop non attivo, nel controllo si riprova
  if (!read) return out()
  const lost = !sl
  try { await D.bx.placeTpsl({ symbol: t.perp, positionId: t.positionId, sl: sl ? null : t.stop, tp: tp || !need ? null : t.target, qty: t.qty }) } catch (e) {
    why = e.message
    // target e stop insieme rifiutati: almeno lo stop da solo
    if (!sl && !tp && need) try { await D.bx.placeTpsl({ symbol: t.perp, positionId: t.positionId, sl: t.stop, qty: t.qty }) } catch (e2) { why = e2.message }
  }
  await load(tries)
  return out({ placed: lost && !!sl })
}
// Chiusura immediata di sicurezza, con avviso; se non riesce si riprova ogni minuto
async function emergency(t, why) {
  t.mustClose = why
  await save(t)
  const ok = await closeNow(t).then(() => true, () => false)
  if (ok) await finish(t, `chiusa subito: ${why}`)
  await D.notify({ title: `⚠ ${short(t.perp)}: ${ok ? 'posizione chiusa subito' : 'CHIUDI A MANO'}`, body: ok ? `Motivo: ${why}.` : `${why} e non riesco a chiuderla: chiudila su Bitunix. Riprovo ogni minuto.`, tag: `liqerr-${t.id}`, perp: t.perp })
  if (!ok) throw new LiqError(`${why}: chiusura non riuscita, chiudila SUBITO su Bitunix (l'app riprova ogni minuto)`, 502)
  throw new LiqError(`Posizione chiusa subito: ${why}`, 502)
}
async function closeNow(t) {
  let err = null
  for (let i = 0; i < 3; i++) {
    if (i) await D.wait(500)
    try {
      const r = await closeOurs(D.bx, { perp: t.perp, positionId: t.positionId, side: t.side, qty: t.qty })
      if (r.gone || r.left !== undefined) return r // left: sul titolo resta solo quello che non è di questa sezione
      await D.wait(300)
      if (!(await D.bx.openPositions(t.perp)).some(x => String(x.positionId) === t.positionId)) return r
      err = new Error('la posizione risulta ancora aperta')
    } catch (e) { err = e }
  }
  throw err
}

const STOP_NAME = { attesa: 'stop', pareggio: 'pareggio', segue: 'stop che segue' }
export const endNote = t => ({ title: `${short(t.perp)}: ${{ target: 'target preso', stop: 'stop preso', pareggio: 'uscita in pareggio', 'stop che segue': 'guadagno chiuso dallo stop' }[t.reason] || t.reason}`, body: `${sideName(t.side)} chiuso${t.exit ? ` a ${t.exit}` : ''} · ${t.pnl >= 0 ? '+' : ''}${f2(t.pnl ?? 0)} USDT${t.R !== null ? ` (${t.R >= 0 ? '+' : ''}${f2(t.R)}R)` : ''}`, tag: `liqend-${t.id}`, perp: t.perp })
// Risultato vero dallo storico di Bitunix (arriva dopo qualche istante; se manca si stima e si riprova)
async function finish(t, reason = null, tries = 3) {
  let h = null
  for (let i = 0; i < tries && !h; i++) { if (i) await D.wait(600); h = await D.bx.positionHistory(t.perp, t.positionId).catch(() => null) }
  const exit = h?.closePrice || t.exitEst || null
  const fee = h?.fee !== null && h?.fee !== undefined ? Math.abs(h.fee) : exit ? (t.qty0 || t.qty) * (t.entry + exit) * FEE / 100 : null
  const pnl = exit ? t.side * (exit - t.entry) * (t.qty0 || t.qty) - fee + (h?.funding || 0) : h?.realizedPNL ?? null
  if (!reason && exit) {
    const near = 0.2 * Math.max(Math.abs(t.entry - t.stop0), 1e-9)
    // con «Pareggio e segui» vale anche uno stop appena mandato e non ancora riletto
    const at = t.rule && [t.stop, ...(t.tries || [])].find(p => t.side * (exit - p) <= near && t.side * (exit - p) >= -near)
    if (t.rule) reason = h?.liqQty > 0 ? 'liquidazione' : at || t.side * (exit - t.stop) <= near ? STOP_NAME[exitPhase({ side: t.side, stop: at || t.stop, be: t.be })] : 'chiusa su Bitunix'
    else reason = h?.liqQty > 0 ? 'liquidazione' : t.side * (exit - t.stop) <= near ? 'stop' : t.side * (exit - t.target) >= -near ? 'target' : 'chiusa su Bitunix'
  }
  Object.assign(t, { status: 'closed', closedAt: t.closedAt || D.now(), reason: t.reason || reason || 'chiusa su Bitunix', exit, fee, funding: h?.funding ?? null, pnl, R: pnl !== null && t.risk > 0 ? pnl / t.risk : null, final: !!h, mustClose: null })
  await save(t); await track(t.positionId, false)
  return t
}

const openOne = async id => {
  const t = /^\d{10,16}$/.test(String(id)) ? await D.getMeta(TR + id) : null
  if (!t) throw new LiqError('Posizione non trovata', 404)
  if (t.status !== 'open') throw new LiqError(t.status === 'closed' ? 'Posizione già chiusa' : 'Posizione non ancora riconosciuta su Bitunix')
  return t
}
export async function closeTrade(id) {
  if (!ordersAllowed()) throw new LiqError('Ordini veri disattivati', 403)
  return turn(String(id), async () => {
  const t = await openOne(id)
  t.exitEst = (await D.bx.tickers([t.perp]).catch(() => ({})))[t.perp]?.last || null
  const r = await closeNow(t)
  return finish(t, r.gone ? null : 'chiusa da te')
  })
}
// Stop solo più vicino, mai più lontano; il target si può spostare. Riletti su Bitunix dopo la modifica.
export async function moveTrade(id, x) {
  if (!ordersAllowed()) throw new LiqError('Ordini veri disattivati', 403)
  return turn(String(id), () => doMove(id, x))
}
async function doMove(id, { stop, target }) {
  const t = await openOne(id)
  const [pairs, tick] = await Promise.all([D.getPairs(), D.bx.tickers([t.perp])])
  const dec = pairs.find(p => p.symbol === t.perp)?.quotePrecision, price = tick[t.perp]?.last
  const ns = +stop > 0 ? roundTo(+stop, dec) : t.stop, nt = +target > 0 ? roundTo(+target, dec) : t.target
  if (!(price > 0)) throw new LiqError('Prezzo non disponibile su Bitunix')
  if (t.side * (ns - t.stop) < 0) throw new LiqError('Lo stop si può solo avvicinare, mai allontanare')
  if (t.side * (price - ns) <= 0) throw new LiqError('Lo stop è già oltre il prezzo attuale: per uscire usa Chiudi subito')
  if (t.side * (nt - price) <= 0) throw new LiqError('Il target è già superato dal prezzo attuale')
  if (ns === t.stop && nt === t.target) return t
  t.tries = [...(t.tries || []), ns].slice(-6)
  await save(t)
  const legs = await D.bx.pendingTpsl(t.perp, t.positionId)
  const sameOrder = legs.find(l => l.sl && l.tp)
  if (sameOrder) await D.bx.modifyTpsl({ orderId: sameOrder.id, sl: ns, tp: nt, qty: t.qty })
  else {
    const l1 = legs.find(l => l.sl), l2 = legs.find(l => l.tp)
    if (ns !== t.stop && l1) await D.bx.modifyTpsl({ orderId: l1.id, sl: ns, qty: t.qty })
    if (nt !== t.target && l2) await D.bx.modifyTpsl({ orderId: l2.id, tp: nt, qty: t.qty })
    // «Pareggio e segui»: il target resta solo nell'app, tranne quando la posizione è in mano a te
    else if (nt !== t.target && t.rule && t.hand) await D.bx.placeTpsl({ symbol: t.perp, positionId: t.positionId, tp: nt, qty: t.qty })
  }
  // da qui il riferimento è quello che dice Bitunix; se lo stop non c'è si rimette, altrimenti si chiude
  const old = { stop: t.stop, target: t.target }
  t.stop = ns; t.target = nt
  const now = await ensureLegs(t, 3)
  if (!now.sl && now.read) return emergency(t, 'lo stop non risulta più attivo dopo la modifica')
  const tol = 10 ** -(dec ?? 6) / 2
  if (now.sl && Math.abs(now.sl - ns) > tol) t.stop = now.sl
  t.slId = now.slId || t.slId
  if (now.tp && Math.abs(now.tp - nt) > tol) t.target = now.tp
  t.moves = [...(t.moves || []), { at: D.now(), from: old, to: { stop: t.stop, target: t.target } }].slice(-20)
  await save(t)
  if (t.stop !== ns || t.target !== nt) throw new LiqError(`Bitunix non ha accettato la modifica: valgono stop ${t.stop} e target ${t.target}`, 502)
  return t
}

// ---------- Posizioni aperte: stop, modifiche fatte su Bitunix, presa in mano ----------
// Da chiamare sempre dentro withOp.
export async function gone(t) {
  t.exitEst = (await D.bx.tickers([t.perp]).catch(() => ({})))[t.perp]?.last || null
  await finish(t)
  await D.notify(endNote(t))
}
export async function closeByApp(t, price, reason) {
  t.exitEst = price
  const r = await closeNow(t)
  await finish(t, r.gone ? null : reason)
  await D.notify(endNote(t))
}
export const managed = t => t.status === 'open' && !!t.rule && !t.hand && !t.mustClose
const same = (a, b) => Math.abs(a - b) <= Math.abs(b) * 1e-6
async function takeHand(t, by, why) {
  t.hand = { at: D.now(), by, why }
  t.handled = true // nello storico resta tra i presi in mano, anche se poi la ridai all'app
  await save(t)
  if (by === 'bitunix') await D.notify({ title: `${short(t.perp)}: presa in mano da te`, body: `Su Bitunix ${why}. L'app non la gestisce più: decidi tu. Stop attivo a ${t.stop}. Puoi ridarla all'app dalla pagina.`, tag: `liqhand-${t.id}`, perp: t.perp })
}
// Stop, target e quantità come sono su Bitunix. Stop mancante: si rimette e si avvisa (se non si riesce, si chiude). Altre modifiche: presa in mano
export async function watchPos(t, pos) {
  const legs = await ensureLegs(t, 1)
  if (!legs.sl) {
    if (!legs.read) { t.unread = (t.unread || 0) + 1; t.slCheck = { at: D.now(), state: 'non leggibile' }; await save(t); if (t.unread === 3) await D.notify({ title: `⚠ ${short(t.perp)}: stop non verificabile`, body: 'Da 3 controlli Bitunix non mi fa leggere lo stop. Controllalo tu.', tag: `liqerr-${t.id}`, perp: t.perp }); return }
    if ((await D.bx.openPositions(t.perp)).some(x => String(x.positionId) === t.positionId)) await emergency(t, `lo stop non c'è più su Bitunix (${legs.why})`)
    return
  }
  const known = [t.stop, ...(t.tries || [])].some(p => same(legs.sl, p)), was = JSON.stringify([t.stop, t.slId, t.slCheck?.state, t.be, t.unread])
  const from = t.stop, tol = (t.qty || 0) * 1e-6, why = []
  if (!known) why.push(`lo stop è passato da ${from} a ${legs.sl}`)
  if (legs.nSl > 1) why.push('c\'è un secondo stop')
  if (t.rule && legs.tp) why.push(`c'è un target a ${legs.tp}`)
  if (pos && Math.abs(pos.qty - t.qty) > tol) why.push(`la quantità è passata da ${t.qty} a ${pos.qty}`)
  if (pos && t.lev0 && pos.leverage && pos.leverage !== t.lev0) why.push(`la leva è passata da ${t.lev0}x a ${pos.leverage}x`)
  t.stop = legs.sl; t.slId = legs.slId; t.unread = 0
  if (legs.tp && !t.rule) t.target = legs.tp
  if (pos && pos.qty < t.qty - tol) { t.qty0 ||= t.qty; t.qty = pos.qty } // chiusa in parte da te; quello che aggiungi resta tuo e l'app non lo chiude
  if (managed(t) && !why.length && pos && exitPhase(t) === 'attesa') setBe(t, pos)
  if (legs.placed) await D.notify({ title: `⚠ ${short(t.perp)}: stop rimesso`, body: `Su Bitunix lo stop non c'era più: l'ho rimesso a ${t.stop}. Una posizione non resta mai senza stop.`, tag: `liqsl-${t.id}`, perp: t.perp })
  if (managed(t) && why.length) { t.slCheck = { at: D.now(), state: 'ok', sl: legs.sl, tp: legs.tp }; return takeHand(t, 'bitunix', why.join(', ')) }
  if (was !== JSON.stringify([t.stop, t.slId, 'ok', t.be, t.unread]) || legs.placed) { t.slCheck = { at: D.now(), state: 'ok', sl: legs.sl, tp: legs.tp }; await save(t) }
}
// Alza (long) o abbassa (short) lo stop: si modifica quello esistente e si rilegge. Se non riesce vale quello di prima e si riprova subito.
// cross = { cross, est }: ora in cui il prezzo ha superato la soglia, salvata con lo spostamento
export async function raiseStop(id, want, price0, cross = null) {
  const t = await getTrade(id)
  if (!t || !managed(t) || t.side * (want - t.stop) <= 0) return { skip: true }
  const from = t.stop, phase0 = exitPhase(t)
  let price = price0, why = null
  for (let i = 0; i < 2; i++) {
    if (i) price = (await D.bx.tickers([t.perp]).catch(() => ({})))[t.perp]?.last || price
    // prezzo già oltre lo stop voluto: Bitunix lo rifiuterebbe, si esce a mercato
    if (t.side * (price - want) <= 0) { await closeByApp(t, price, 'uscita a mercato: prezzo oltre lo stop'); return { closed: true } }
    if (!t.slId) t.slId = (await D.bx.pendingTpsl(t.perp, t.positionId).catch(() => [])).find(x => x.sl)?.id || null
    if (!(t.tries || []).includes(want)) { t.tries = [...(t.tries || []), want].slice(-6); await save(t) } // prima di mandarlo: se la risposta si perde, so che è mio
    if (t.slId) try { await D.bx.modifyTpsl({ orderId: t.slId, sl: want, qty: t.qty }); why = null } catch (e) { why = e.message } else why = 'stop non trovato'
    let legs
    try { legs = await D.bx.pendingTpsl(t.perp, t.positionId) } catch (e) { return { why: `stop non riletto: ${e.message}` } }
    const sl = legs.find(x => x.sl)
    if (!sl) {
      if (!(await D.bx.openPositions(t.perp)).some(x => String(x.positionId) === t.positionId)) return { gone: true } // chiusa mentre lo spostavo
      t.stop = want
      await watchPos(t, null)
      return { ok: true }
    }
    t.slId = sl.id
    if (same(sl.sl, want)) {
      t.stop = sl.sl; t.slCheck = { at: D.now(), state: 'ok', sl: sl.sl, tp: null }
      const mv = { at: D.now(), ...cross, from: { stop: from }, to: { stop: t.stop }, by: 'app' }
      t.moves = [...(t.moves || []), mv].slice(-40); t.lag = addLag(t.lag, mv)
      await save(t)
      if (phase0 === 'attesa') await D.notify({ title: `${short(t.perp)}: pareggio protetto`, body: `Stop portato a ${t.stop}: da qui, commissioni comprese, non dovresti più perdere. Lo stop ora segue il prezzo.`, tag: `liqbe-${t.id}`, perp: t.perp })
      return { ok: true }
    }
    if (![t.stop, ...(t.tries || [])].some(p => same(sl.sl, p))) { await watchPos(t, null); return { hand: true } }
    t.stop = sl.sl
    why ||= `su Bitunix risulta ancora ${sl.sl}`
  }
  await save(t)
  return { why }
}
// «Prendi in mano»: l'app smette di gestirla, lo stop attuale resta su Bitunix. «Ridai all'app»: riparte da com'è adesso su Bitunix
export async function setHand(id, on) {
  if (!ordersAllowed()) throw new LiqError('Ordini veri disattivati', 403)
  return turn(String(id), async () => {
    const t = await openOne(id)
    if (on) { if (!t.hand) await takeHand(t, 'tu', 'decisa da te'); return t }
    if (managed(t)) return t
    const pos = (await D.bx.openPositions(t.perp)).find(x => String(x.positionId) === t.positionId)
    if (!pos) throw new LiqError('La posizione non c\'è più su Bitunix')
    const legs = await D.bx.pendingTpsl(t.perp, t.positionId), sls = legs.filter(x => x.sl)
    if (sls.length > 1) throw new LiqError('Su Bitunix ci sono più stop: lasciane uno solo, poi riprova')
    if (!sls.length) throw new LiqError('Lo stop non risulta su Bitunix: lo rimetto entro un minuto, poi riprova')
    t.stop = sls[0].sl; t.slId = sls[0].id
    if (pos.qty > t.qty * (1 + 1e-6)) throw new LiqError('Hai aggiunto quantità su Bitunix: quella parte è tua e l\'app non la gestisce. Chiudila, poi riprova')
    // il target su Bitunix chiuderebbe la posizione: si toglie, ma lo stop non manca mai
    const both = legs.find(x => x.sl && x.tp)
    if (both) { await D.bx.placeTpsl({ symbol: t.perp, positionId: t.positionId, sl: t.stop, qty: t.qty }); t.slId = null }
    for (const l of legs.filter(x => x.tp)) await D.bx.cancelStopLoss({ symbol: t.perp, orderId: l.id })
    const s = await getLiqSettings()
    Object.assign(t, { hand: null, backAt: D.now(), tries: [], rule: t.rule || exitOf(s), slip: t.slip ?? await exitSlip(), entry: pos.entry || t.entry, lev0: pos.leverage || t.lev0 })
    setBe(t, pos)
    await D.setMeta(`liq:fx:${t.id}`, null)
    await save(t)
    const now = await ensureLegs(t, 2)
    if (!now.sl && now.read) return emergency(t, 'lo stop non risulta attivo')
    if (now.sl) { t.stop = now.sl; t.slId = now.slId; await save(t) }
    return t
  })
}

// ---------- Controllo ogni minuto delle posizioni della sezione ----------
export async function guard() {
  if (!ordersAllowed()) return { off: true }
  const all = await D.listTrades(), act = all.filter(t => ['open', 'unknown', 'sending'].includes(t.status))
  const late = all.filter(t => t.status === 'closed' && !t.final && (t.retries || 0) < 8 && D.now() - t.closedAt < 2 * 3600000).slice(0, 2)
  for (const t of late) { t.retries = (t.retries || 0) + 1; await finish(t, t.reason, 1).catch(() => {}) }
  if (!act.length) return { open: 0 }
  const live = await D.bx.openPositions() // se non si legge: errore, non si fa niente e si riprova tra un minuto
  const out = { open: act.length, closed: 0 }
  for (const x of act) try { await withOp(x.id, async () => { // se un'altra operazione è in corso su questa posizione, si ripassa tra un minuto
    const t = await D.getMeta(TR + x.id) // riletta: può essere stata chiusa o modificata dalla pagina in questo momento
    if (!t || t.status !== x.status) return
    if (t.status !== 'open') {
      if (D.now() - t.openedAt < 30000) return // l'apertura è ancora in corso
      const taken = new Set(all.map(x => x.positionId).filter(Boolean))
      const pos = live.find(x => x.symbol === t.perp && x.side === t.side && !taken.has(String(x.positionId)) && x.ctime >= t.openedAt - 2000 && x.ctime <= t.openedAt + 60000)
      if (pos) await adopt(t, pos)
      else if (D.now() - t.openedAt > 600000) { t.status = 'failed'; t.note = 'nessuna posizione nata da questo ordine'; await save(t) }
      return
    }
    if (!live.some(x => String(x.positionId) === t.positionId)) {
      // chiusa solo dopo due letture di fila senza (una lettura vuota per errore non chiude niente)
      t.missing = (t.missing || 0) + 1
      if (t.missing < 2) { await save(t); return }
      await gone(t); out.closed++
      return
    }
    if (t.missing) { t.missing = 0; await save(t) }
    if (t.mustClose) { await emergency(t, t.mustClose); return }
    await watchPos(t, live.find(x => String(x.positionId) === t.positionId))
  }) } catch (e) { (out.errors ||= []).push(`${t.perp}: ${e.message}`) }
  return out
}

// valori dell'uscita cambiati in Regole, applicati anche alle posizioni aperte: lo stop non torna indietro (raiseStop accetta solo stop più vicini)
export async function ruleTrades(rule) {
  const out = { n: 0, busy: 0 }
  for (const x of (await D.openTrades()).filter(managed)) {
    const r = await withOp(x.id, async () => { const t = await getTrade(x.id); if (!t || !managed(t)) return {}; t.rule = rule; await save(t); return { ok: true } }, 8000)
    if (r?.ok) out.n++; else if (r?.busy) out.busy++
  }
  return out
}
// Posizioni aperte con prezzo e risultato attuali, e storico
export async function tradesView(prices = {}) {
  const all = await D.listTrades(), s = await getLiqSettings(), rise = {}
  // prezzo a cui lo stop comincerà a muoversi
  for (const t of all.filter(t => t.status === 'open' && managed(t) && t.be)) { const [fx, atr] = await Promise.all([D.getMeta(`liq:fx:${t.id}`).catch(() => null), D.atr(t.perp).catch(() => null)]); rise[t.id] = riseAt({ side: t.side, be: t.be, exit: t.rule, stop: t.stop, on: fx?.on, tight: fx?.tight }, atr) }
  const open = all.filter(t => ['open', 'unknown', 'sending'].includes(t.status)).map(t => {
    const px = prices[t.perp] ?? null
    const fees = p => t.qty * (t.entry + p) * (t.feePct || FEE) / 100, ph = t.rule && t.be ? exitPhase(t) : null
    // profitto bloccato = quanto resta se scatta lo stop di adesso, tolte commissioni e slittamento; cashback solo come stima a parte
    return { ...t, tries: undefined, rise: rise[t.id] ?? null, phase: ph, locked: ph && ph !== 'attesa' ? t.side * (t.stop - t.entry) * t.qty - fees(t.stop) - t.qty * t.stop * (t.slip || 0) / 100 : null, cashback: fees(px || t.entry) * CASHBACK / 100, price: px, upnl: upnlOf(t, px) }
  })
  return { open, closed: all.filter(t => t.status === 'closed').slice(0, 200), day: dayStats(all, s, D.now()) }
}
