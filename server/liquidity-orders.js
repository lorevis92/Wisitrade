// Ordini della sezione Liquidità (Bitunix): apre e chiude solo Lorenzo, dalla pagina. Regole in docs/liquidita.md. Non toglierle:
//  - solo con il codice di controllo (rotte in api/index.js) e con LIVE_TRADING=on e le chiavi Bitunix;
//  - separati da Apertura USA: si salvano in wt_meta `liq:tr:<ora>`, mai in wt_positions; clientId con prefisso 'wl' (non 'wt'),
//    quindi per la strategia sono posizioni non sue e non le tocca (server/live.js, regola 1); i loro positionId stanno in
//    `liq:pos`, così la strategia non li conta nemmeno nel limite di posizioni. Qui si toccano solo posizioni registrate qui;
//  - margine isolato impostato e riletto; una posizione per titolo; niente se sul titolo c'è già una posizione o un ordine;
//  - un solo ordine alla volta per titolo (prenotazione `liq:claim:<titolo>`, chiave primaria): un doppio tocco non apre due volte;
//  - stop e target DENTRO l'ordine e riletti dopo: se lo stop non risulta attivo si prova una volta a metterlo, altrimenti si
//    chiude subito e si avvisa. Lo stop si ricontrolla ogni minuto (guard);
//  - stop mai oltre la liquidazione; dopo l'entrata lo stop si può solo avvicinare;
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
import { cleanLiqSettings, planFor, netRR, settleSignal, FEE, SLIP, KINDS, ADVICE } from '../shared/liquidity.js'

export class LiqError extends Error { constructor(msg, status = 400, extra = {}) { super(msg); this.status = status; this.extra = extra } }
export const LIQ_PREFIX = 'wl'
const TR = 'liq:tr:', NOAPI = 'liq:noapi'
const LIQ_FEE = 0.1 // commissione di liquidazione stimata, come nella strategia

// Dipendenze sostituibili nelle prove (tests/liquidity-orders.test.mjs)
export const D = {
  bx, getPairs, getMeta, setMeta, now: () => Date.now(), wait: ms => new Promise(r => setTimeout(r, ms)), nyInfo: () => nyInfo(),
  context: null, notify: async () => {}, // da server/liquidity.js: zone del titolo e notifiche
  insert: async (key, value) => !(await db().from('wt_meta').insert({ key, value })).error,
  remove: key => q(db().from('wt_meta').delete().eq('key', key)),
  listTrades: async () => (await q(db().from('wt_meta').select('key, value').like('key', `${TR}%`).order('key', { ascending: false }).limit(400))).map(r => r.value).filter(Boolean),
  recentSignal: async perp => (await q(db().from('wt_meta').select('value').like('key', `liq:sig:%:${perp}:%`).order('key', { ascending: false }).limit(1)))[0]?.value || null,
  strategyState,
}
export const ordersAllowed = () => process.env.LIVE_TRADING === 'on' && D.bx.hasKeys()
const save = t => D.setMeta(TR + t.id, t)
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

// Risultato di oggi e pausa dopo due stop di fila (trade chiusi di questa sezione)
export function dayStats(trades, s, now) {
  const closed = trades.filter(t => t.status === 'closed').sort((a, b) => b.closedAt - a.closedAt), today = liqDay(now)
  const pnl = closed.filter(t => liqDay(t.closedAt) === today).reduce((x, t) => x + (t.pnl || 0), 0)
  const isStop = t => t?.reason === 'stop' && t.pnl < 0
  const until = isStop(closed[0]) && isStop(closed[1]) && s.pauseMin > 0 ? closed[0].closedAt + s.pauseMin * 60000 : 0
  const limit = s.capital * s.dayLossPct / 100
  return { pnl, limit, over: pnl <= -limit, pauseUntil: until > now ? until : null, n: closed.filter(t => liqDay(t.closedAt) === today).length }
}

// ---------- Anteprima: tutti i numeri prima della conferma ----------
// stop e target: quelli scelti da te se ci sono, altrimenti quelli dell'app per il lato scelto, ricalcolati adesso.
export async function preview(input) {
  const perp = String(input.symbol || '').toUpperCase(), side = input.side === -1 ? -1 : input.side === 1 ? 1 : 0
  if (!/^[A-Z0-9]{2,24}$/.test(perp) || !side) throw new LiqError('Ordine non valido')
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
  const riskUsd = s.capital * s.riskPct / 100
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
  if (day.pauseUntil) warn('pausa', `Due stop di fila: pausa ancora per ${Math.ceil((day.pauseUntil - D.now()) / 60000)} minuti`)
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
    leverage: lev, maxLev, margin: usedMargin, marginAsked: margin, qty, notional, loss, lossPct: loss / s.capital * 100, gain, fees: qty * (price + stop) * FEE / 100, rr, liq, adviceMargin, riskUsd, free,
    blocks, warnings, day, capital: s.capital, dec, tick: 10 ** -(dec ?? 2), sigId: liveSig ? input.sigId : null, sigEnd: ended, sig: ref ? { kind: ref.kind, grade: ref.grade, advice: ref.advice } : null, at: D.now(),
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
export async function openTrade(input) {
  if (!ordersAllowed()) throw new LiqError('Ordini veri disattivati: servono LIVE_TRADING=on e le chiavi Bitunix', 403)
  const perp = String(input.symbol || '').toUpperCase()
  const key = await claim(perp)
  if (!key) throw new LiqError('Un ordine su questo titolo è già in corso: niente doppia apertura', 409)
  try { return await doOpen(perp, input) } finally { await D.remove(key).catch(() => {}) }
}
async function doOpen(perp, input) {
  const p = await preview(input) // prezzo, stop, target e R:R ricalcolati adesso
  if (p.blocks.length) throw new LiqError(p.blocks.map(b => b.text).join(' · '), 400, { preview: p })
  const ack = new Set(Array.isArray(input.ack) ? input.ack : [])
  if (p.warnings.some(w => !ack.has(w.code))) return { needConfirm: true, preview: p }
  const { side, qty, stop, target, leverage } = p
  const [before, orders] = await Promise.all([D.bx.openPositions(perp), D.bx.pendingOrders(perp)])
  if (before.length) throw new LiqError('Su questo titolo c\'è già una posizione aperta su Bitunix')
  if (orders.length) throw new LiqError('Su questo titolo c\'è già un ordine in attesa su Bitunix')
  try { await ensureIsolated(D.bx, perp, leverage) } catch (e) { throw new LiqError(e instanceof LiveSkip ? e.message : `Margine o leva non impostabili: ${e.message}`) }

  const sentAt = D.now()
  const t = {
    id: String(sentAt), perp, side, leverage, qty, margin: p.margin, priceAtSend: p.price, entry: p.price, stop, stop0: stop, target, risk: p.loss, capital: p.capital, rr: p.rr,
    clientId: `${LIQ_PREFIX}${sentAt.toString(36)}`, openedAt: sentAt, status: 'sending', sigId: p.sigId, sig: p.sig, warnings: p.warnings.map(w => w.code), moves: [],
  }
  await save(t) // registrato prima di inviare: qualunque cosa succeda dopo, il controllo ogni minuto lo ritrova
  let sendErr = null
  try { t.orderId = String((await D.bx.openMarket({ symbol: perp, side, qty, clientId: t.clientId, slPrice: stop, tpPrice: target }))?.orderId || '') || null } catch (e) { sendErr = e }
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
  return { trade: await adopt(t, pos) }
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
  Object.assign(t, { status: 'open', positionId: String(pos.positionId), qty: pos.qty || t.qty, entry: pos.entry || t.priceAtSend, liqPrice: pos.liqPrice, fillAt: pos.ctime || D.now(), note: null })
  await save(t); await track(t.positionId, true)
  if (pos.marginMode && pos.marginMode !== 'ISOLATION') return emergency(t, `la posizione risultava in margine ${pos.marginMode}`)
  const legs = await ensureLegs(t, 4)
  if (!legs.sl) return emergency(t, `lo stop non è attivo su Bitunix (${legs.why})`)
  if (t.liqPrice && t.side * (t.stop - t.liqPrice) <= 0) return emergency(t, 'lo stop era oltre il prezzo di liquidazione vero')
  t.slCheck = { at: D.now(), state: 'ok', sl: legs.sl, tp: legs.tp }
  await save(t)
  if (!legs.tp) await D.notify({ title: `⚠ ${short(t.perp)}: target non attivo`, body: `Lo stop c'è, il target a ${t.target} no: mettilo dalla pagina o su Bitunix.`, tag: `liqtp-${t.id}`, perp: t.perp })
  return t
}
// Legge stop e target attivi; quello che manca si rimette una volta e si rilegge
async function ensureLegs(t, tries = 2) {
  let sl = null, tp = null, why = 'non trovato', read = false
  const load = async n => {
    for (let i = 0; i < n; i++) {
      if (i) await D.wait(400)
      try { const l = await D.bx.pendingTpsl(t.perp, t.positionId); read = true; sl = l.find(x => x.sl)?.sl ?? null; tp = l.find(x => x.tp)?.tp ?? null; if (sl && tp) return } catch (e) { why = `non leggibile: ${e.message}` }
    }
  }
  await load(tries)
  if (sl && tp) return { sl, tp, read }
  // non leggibile: non si aggiunge niente alla cieca (sarebbe un doppione). All'apertura vale come stop non attivo, nel controllo si riprova
  if (!read) return { sl, tp, why, read }
  try { await D.bx.placeTpsl({ symbol: t.perp, positionId: t.positionId, sl: sl ? null : t.stop, tp: tp ? null : t.target, qty: t.qty }) } catch (e) {
    why = e.message
    // target e stop insieme rifiutati: almeno lo stop da solo
    if (!sl && !tp) try { await D.bx.placeTpsl({ symbol: t.perp, positionId: t.positionId, sl: t.stop, qty: t.qty }) } catch (e2) { why = e2.message }
  }
  await load(tries)
  return { sl, tp, why, read }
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

// Risultato vero dallo storico di Bitunix (arriva dopo qualche istante; se manca si stima e si riprova)
async function finish(t, reason = null, tries = 3) {
  let h = null
  for (let i = 0; i < tries && !h; i++) { if (i) await D.wait(600); h = await D.bx.positionHistory(t.perp, t.positionId).catch(() => null) }
  const exit = h?.closePrice || t.exitEst || null
  const fee = h?.fee !== null && h?.fee !== undefined ? Math.abs(h.fee) : exit ? t.qty * (t.entry + exit) * FEE / 100 : null
  const pnl = exit ? t.side * (exit - t.entry) * t.qty - fee + (h?.funding || 0) : h?.realizedPNL ?? null
  if (!reason && exit) {
    const near = 0.2 * Math.max(Math.abs(t.entry - t.stop0), 1e-9)
    reason = h?.liqQty > 0 ? 'liquidazione' : t.side * (exit - t.stop) <= near ? 'stop' : t.side * (exit - t.target) >= -near ? 'target' : 'chiusa su Bitunix'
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
  const t = await openOne(id)
  t.exitEst = (await D.bx.tickers([t.perp]).catch(() => ({})))[t.perp]?.last || null
  const r = await closeNow(t)
  return finish(t, r.gone ? null : 'chiusa da te')
}
// Stop solo più vicino, mai più lontano; il target si può spostare. Riletti su Bitunix dopo la modifica.
export async function moveTrade(id, { stop, target }) {
  if (!ordersAllowed()) throw new LiqError('Ordini veri disattivati', 403)
  const t = await openOne(id)
  const [pairs, tick] = await Promise.all([D.getPairs(), D.bx.tickers([t.perp])])
  const dec = pairs.find(p => p.symbol === t.perp)?.quotePrecision, price = tick[t.perp]?.last
  const ns = +stop > 0 ? roundTo(+stop, dec) : t.stop, nt = +target > 0 ? roundTo(+target, dec) : t.target
  if (!(price > 0)) throw new LiqError('Prezzo non disponibile su Bitunix')
  if (t.side * (ns - t.stop) < 0) throw new LiqError('Lo stop si può solo avvicinare, mai allontanare')
  if (t.side * (price - ns) <= 0) throw new LiqError('Lo stop è già oltre il prezzo attuale: per uscire usa Chiudi subito')
  if (t.side * (nt - price) <= 0) throw new LiqError('Il target è già superato dal prezzo attuale')
  if (ns === t.stop && nt === t.target) return t
  const legs = await D.bx.pendingTpsl(t.perp, t.positionId)
  const sameOrder = legs.find(l => l.sl && l.tp)
  if (sameOrder) await D.bx.modifyTpsl({ orderId: sameOrder.id, sl: ns, tp: nt, qty: t.qty })
  else {
    const l1 = legs.find(l => l.sl), l2 = legs.find(l => l.tp)
    if (ns !== t.stop && l1) await D.bx.modifyTpsl({ orderId: l1.id, sl: ns, qty: t.qty })
    if (nt !== t.target && l2) await D.bx.modifyTpsl({ orderId: l2.id, tp: nt, qty: t.qty })
  }
  // da qui il riferimento è quello che dice Bitunix; se lo stop non c'è si rimette, altrimenti si chiude
  const old = { stop: t.stop, target: t.target }
  t.stop = ns; t.target = nt
  const now = await ensureLegs(t, 3)
  if (!now.sl && now.read) return emergency(t, 'lo stop non risulta più attivo dopo la modifica')
  const tol = 10 ** -(dec ?? 6) / 2
  if (now.sl && Math.abs(now.sl - ns) > tol) t.stop = now.sl
  if (now.tp && Math.abs(now.tp - nt) > tol) t.target = now.tp
  t.moves = [...(t.moves || []), { at: D.now(), from: old, to: { stop: t.stop, target: t.target } }].slice(-20)
  await save(t)
  if (t.stop !== ns || t.target !== nt) throw new LiqError(`Bitunix non ha accettato la modifica: valgono stop ${t.stop} e target ${t.target}`, 502)
  return t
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
  for (const x of act) try {
    const t = await D.getMeta(TR + x.id) // riletta: può essere stata chiusa o modificata dalla pagina in questo momento
    if (!t || t.status !== x.status) continue
    if (t.status !== 'open') {
      if (D.now() - t.openedAt < 30000) continue // l'apertura è ancora in corso
      const taken = new Set(all.map(x => x.positionId).filter(Boolean))
      const pos = live.find(x => x.symbol === t.perp && x.side === t.side && !taken.has(String(x.positionId)) && x.ctime >= t.openedAt - 2000 && x.ctime <= t.openedAt + 60000)
      if (pos) await adopt(t, pos)
      else if (D.now() - t.openedAt > 600000) { t.status = 'failed'; t.note = 'nessuna posizione nata da questo ordine'; await save(t) }
      continue
    }
    if (!live.some(x => String(x.positionId) === t.positionId)) {
      // chiusa solo dopo due letture di fila senza (una lettura vuota per errore non chiude niente)
      t.missing = (t.missing || 0) + 1
      if (t.missing < 2) { await save(t); continue }
      t.exitEst = (await D.bx.tickers([t.perp]).catch(() => ({})))[t.perp]?.last || null
      await finish(t); out.closed++
      await D.notify({ title: `${short(t.perp)}: ${t.reason === 'target' ? 'target preso' : t.reason === 'stop' ? 'stop preso' : t.reason}`, body: `${sideName(t.side)} chiuso${t.exit ? ` a ${t.exit}` : ''} · ${t.pnl >= 0 ? '+' : ''}${f2(t.pnl ?? 0)} USDT${t.R !== null ? ` (${t.R >= 0 ? '+' : ''}${f2(t.R)}R)` : ''}`, tag: `liqend-${t.id}`, perp: t.perp })
      continue
    }
    if (t.missing) { t.missing = 0; await save(t) }
    if (t.mustClose) { await emergency(t, t.mustClose); continue }
    const legs = await ensureLegs(t, 1)
    if (legs.sl) { if (t.slCheck?.state !== 'ok' || t.stop !== legs.sl) { t.stop = legs.sl; t.slCheck = { at: D.now(), state: 'ok', sl: legs.sl, tp: legs.tp }; t.unread = 0; await save(t) } continue }
    if (!legs.read) { t.unread = (t.unread || 0) + 1; t.slCheck = { at: D.now(), state: 'non leggibile' }; await save(t); if (t.unread === 3) await D.notify({ title: `⚠ ${short(t.perp)}: stop non verificabile`, body: 'Da 3 minuti Bitunix non mi fa leggere lo stop. Controllalo tu.', tag: `liqerr-${t.id}`, perp: t.perp }); continue }
    if ((await D.bx.openPositions(t.perp)).some(x => String(x.positionId) === t.positionId)) await emergency(t, `lo stop non c'è più su Bitunix (${legs.why})`)
  } catch (e) { (out.errors ||= []).push(`${t.perp}: ${e.message}`) }
  return out
}

// Posizioni aperte con prezzo e risultato attuali, e storico
export async function tradesView(prices = {}) {
  const all = await D.listTrades(), s = await getLiqSettings()
  const open = all.filter(t => ['open', 'unknown', 'sending'].includes(t.status)).map(t => {
    const px = prices[t.perp] ?? null
    return { ...t, price: px, upnl: px ? t.side * (px - t.entry) * t.qty - t.qty * (t.entry + px) * FEE / 100 : null }
  })
  return { open, closed: all.filter(t => t.status === 'closed').slice(0, 200), day: dayStats(all, s, D.now()) }
}
