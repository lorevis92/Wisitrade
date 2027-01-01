// Wisi Trade (strategia Apertura USA) — tutte le API in una sola funzione Vercel (vercel.json riscrive /api/* qui).
import crypto from 'node:crypto'
import { normalizeSettings, settingsFor, sizing, isTradingDay, STRATEGY_SYMBOLS, STRATEGY_DEFAULTS } from '../shared/opening.js'
import { getCapital, syncCapitalSetting, restartCapital } from '../server/capital.js'
import { runSimulation, simulationSteps } from '../shared/engine.js'
import { addDays, weekdayOf, nyTs } from '../shared/time.js'
import { archiveStatus, fillArchive, loadDays, dayBars, EXTRA_SYMBOLS } from '../server/archive.js'
import { db, q, getMeta, setMeta } from '../server/db.js'
import { klinesBack } from '../server/bitunix.js'
import { nyInfo } from '../server/session.js'
import { subscribe, pushStatus, testPush, ackPush } from '../server/push.js'
import { tick } from '../server/tick.js'
import { closeManual, liveAllowed } from '../server/strategy.js'
import { ensureIndex, getIndexRaw, indexOf } from '../server/mindex.js'
import { spreadSummary } from '../server/spreads.js'
import { waitUntil } from '@vercel/functions'
import { fastEntries } from '../server/fast-run.js'
import { operable, keepOperable, operableView, clearMarks } from '../server/operable.js'
import { compareDay } from '../server/compare.js'
import { loadOrderData } from '../server/secs.js'
import { loadLiveSlip, slipValues, SLIP_KINDS, SLIP_DEFAULT, SLIP_LAST, SLIP_MIN_N } from '../server/slippage.js'
import { adapter, adapterOf } from '../server/exchanges/index.js'
import { EX_LIST, DEFAULT_EX, ACCOUNT_KEYS, isEx, liveKey, kindOf, exOf, isAccount, acctName, exName, exSuffix, prepDay } from '../shared/venues.js'
import { skipKey, brakeKey } from '../server/strategy.js'
import { cmpKey } from '../server/compare.js'
import { runLiquidity, strategyHours, liqView, liqChart, liqTitles, liqPrice, signalHistory, setWatch, setAlerts, notices, applyExit, saveLiqSettings } from '../server/liquidity.js'
import { runPaper, paperView, paperPlan, paperTrades, openPaper, movePaper, checkPaper, autoPaper, closePaper, resetPaper } from '../server/liquidity-paper.js'
import { preview, openTrade, closeTrade, moveTrade, setHand } from '../server/liquidity-orders.js'
import { runFollow } from '../server/liquidity-follow.js'
import { A as liqAuto, setAuto, autoInfo, autoHistory, closeAll } from '../server/liquidity-auto.js'
import { asLiq } from '../server/rate.js'

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status } }
const safeEq = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
const bearer = req => (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
const isAdmin = req => !!process.env.ADMIN_TOKEN && safeEq(bearer(req), process.env.ADMIN_TOKEN)
const requireAdmin = req => { if (!isAdmin(req)) throw new HttpError(401, 'Codice di controllo non valido') }
const requireCron = (req, url) => {
  const key = bearer(req) || url.searchParams.get('key') || ''
  if (!process.env.CRON_SECRET || !safeEq(key, process.env.CRON_SECRET)) throw new HttpError(401, 'Non autorizzato')
}
// ---------- Strategia ----------
function dailySummary(closed) {
  const days = new Map()
  for (const p of [...closed].sort((a, b) => a.opened_at - b.opened_at)) {
    const d = days.get(p.day) || { day: p.day, n: 0, wins: 0, pnl: 0, capital: p.capital || null }
    d.n++; if (p.pnl > 0) d.wins++; d.pnl += p.pnl || 0
    days.set(p.day, d)
  }
  return [...days.values()].map(d => ({ ...d, pct: d.capital ? d.pnl / d.capital * 100 : null })).sort((a, b) => (a.day < b.day ? 1 : -1))
}

// Exchange dai parametri (?ex=bitunix|bitget): chiave del conto del Reale (live, live:bitget)
const exParam = v => (isEx(v) ? v : DEFAULT_EX)
const keyParam = ex => liveKey(exParam(ex))
// SQL da eseguire su Supabase se i conti di un exchange non ci sono ancora (supabase/schema.sql, in fondo)
const missingAccount = mode => new HttpError(409, `Il conto ${acctName(mode)} non c'è ancora nel database: esegui su Supabase lo SQL "Più exchange" in fondo a supabase/schema.sql.`)

async function strategyView(mode) {
  const ex = exOf(mode), a = adapter(ex), X = a.name
  const acc = await q(db().from('wt_accounts').select('*').eq('mode', mode).maybeSingle())
  if (!acc) return { mode, kind: kindOf(mode), exchange: { id: ex, name: X }, missing: true, why: missingAccount(mode).message }
  const s = settingsFor(mode, acc.settings)
  let platform
  if (!a.hasKeys()) platform = { balance: null, error: `Chiavi API ${X} non configurate su Vercel` }
  else {
    try { const b = await a.account(); platform = { balance: b.equity, available: b.available, margin: b.margin, upnl: b.upnl } }
    catch (e) { platform = { balance: null, error: e.message } }
  }
  const [open, closed] = await Promise.all([
    q(db().from('wt_positions').select('*').eq('mode', mode).eq('status', 'open').order('opened_at')),
    q(db().from('wt_positions').select('*').eq('mode', mode).eq('status', 'closed').order('closed_at', { ascending: false }).limit(1500)),
  ])
  const prices = open.length ? await a.tickers(open.map(p => a.perpOf(p.symbol))).catch(() => ({})) : {}
  const n = nyInfo()
  const [skips, mindex, last, prepRows, brake, daystop, active, apiList] = await Promise.all([
    getMeta(skipKey(ex, n.date)),
    getMeta(`mindex:${n.date}`),
    getMeta('last:tick'),
    q(db().from('wt_prep').select('symbol, data').eq('day', prepDay(ex, n.date))),
    getMeta(brakeKey(ex, n.date)),
    getMeta(`daystop:${mode}:${n.date}`),
    getMeta(`active:${mode}`),
    operableView(s.symbols, ex).catch(e => ({ error: e.message })),
  ])
  let gp = 0, gl = 0, wins = 0
  for (const p of closed) { if (p.pnl > 0) { gp += p.pnl; wins++ } else gl -= p.pnl || 0 }
  // capitale dedicato: attuale, partenza, risultato dalla partenza e storico delle modifiche
  const cap = await getCapital(mode)
  const dayPnl = closed.filter(p => p.day === n.date).reduce((a, p) => a + (p.pnl || 0), 0)
  const capital = cap ? {
    current: cap.current, start: cap.start, startAt: cap.startAt, set: cap.set, lossRef: cap.lossRef, trades: cap.trades || 0,
    net: cap.current - cap.start, pct: cap.start > 0 ? (cap.current / cap.start - 1) * 100 : null,
    halted: cap.halted || null, dayStop: cap.dayStop?.day === n.date ? cap.dayStop : null, dayPnl, history: (cap.history || []).slice().reverse(),
  } : null
  const sizeBase = platform.balance ?? 0 // nel Reale = saldo totale dell'exchange (equity), come in openSignal
  // slittamento vero per tipo d'entrata e d'uscita (ultimi 30 trade di ogni tipo, ricalcolato ogni sera: server/slippage.js),
  // per tarare la Simulazione
  const saved = await loadLiveSlip(ex)
  const sv = slipValues(saved)
  const slipByKind = { at: saved?.at ?? null, last: SLIP_LAST, minN: SLIP_MIN_N, dflt: SLIP_DEFAULT, list: Object.entries(SLIP_KINDS).map(([k, label]) => ({ key: k, label, ...sv[k] })) }
  // slittamento trade per trade: prezzo del segnale e prezzo eseguito sull'exchange, in entrata e in uscita (in % per lato).
  // Segnale = soglia d'entrata (apertura ± 1,25 × movimento) e livello d'uscita (stop, livello che segue, chiusura della candela).
  // Convenzione: negativo = peggio per te. rilevazione = soglia → prezzo letto al segnale (entrata veloce), esecuzione = prezzo letto → eseguito.
  const rows = closed.filter(p => p.exchange?.slip?.fillIn && p.exchange.slip.sigIn).slice(0, 300)
  const list = rows.map(p => {
    const x = p.exchange.slip
    const inPct = p.side * (x.sigIn - x.fillIn) / x.sigIn * 100
    const outPct = x.fillOut && x.sigOut ? p.side * (x.fillOut - x.sigOut) / x.sigOut * 100 : null
    const detPct = x.sigPx && x.sigPx !== x.sigIn ? p.side * (x.sigIn - x.sigPx) / x.sigIn * 100 : null
    const tm = p.exchange.timing || null
    return {
      src: tm?.src || null, signalAt: tm?.signalAt ?? null, orderAt: tm?.orderAt ?? null, fillAt: tm?.fillAt ?? null,
      delay: tm?.fillAt && tm?.signalAt ? (tm.fillAt - tm.signalAt) / 1000 : null, orderDelay: tm?.orderAt && tm?.signalAt ? (tm.orderAt - tm.signalAt) / 1000 : null,
      id: p.id, day: p.day, symbol: p.symbol, side: p.side, sigIn: x.sigIn, fillIn: x.fillIn, sigOut: x.sigOut ?? null, fillOut: x.fillOut ?? null,
      inPct, outPct, detPct, sigPx: x.sigPx ?? null, fee: x.fee ?? p.fees, funding: x.funding ?? null, byExchange: !!x.byExchange, pnl: p.pnl, pct: p.pnl / (p.entry * p.qty) * 100,
    }
  })
  const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
  const outs = list.filter(r => r.outPct !== null)
  const dl = list.filter(r => r.delay !== null && r.delay >= 0)
  const slippage = { n: list.length, avgIn: avg(list.map(r => r.inPct)), avgOut: avg(outs.map(r => r.outPct)), nOut: outs.length, list,
    avgDelay: avg(dl.map(r => r.delay)), nDelay: dl.length, avgDelayFast: avg(dl.filter(r => r.src === 'veloce').map(r => r.delay)), nFast: dl.filter(r => r.src === 'veloce').length }
  return {
    mode, kind: kindOf(mode), exchange: { id: ex, name: X }, enabled: acc.enabled, settings: s, platform, capital, slippage, slipByKind,
    // titoli scelti non operabili via API sull'exchange (non si tentano)
    operable: apiList,
    // configurazione attiva: nome (impostazione salvata da cui viene, o "personalizzata") e data dell'ultima modifica
    active: { name: active?.name || (Object.keys(acc.settings || {}).length ? 'personalizzata' : 'default dell\'app'), presetId: active?.presetId ?? null, edited: !!active?.edited, at: active?.at || acc.updated_at || null },
    sizing: sizing(s, sizeBase, s.capitalMode === 'dedicated' ? (cap?.current ?? 0) : undefined),
    open: open.map(p => {
      const px = prices[a.perpOf(p.symbol)]?.last ?? null
      const hq = p.half_done && p.half_qty > 0 ? p.half_qty : 0 // con "Metà subito" una metà è già chiusa
      return { ...p, price: px, upnl: px ? p.side * (px - p.entry) * (p.qty - hq) + (hq ? p.side * (p.half_px - p.entry) * hq : 0) : null }
    }),
    trades: closed.slice(0, 300),
    days: dailySummary(closed),
    totals: { n: closed.length, wins, net: gp - gl, pf: gl > 0 ? gp / gl : null },
    today: { date: n.date, tradingDay: isTradingDay(n.date, n.isWeekday), minutes: n.minutes, skips: skips?.[mode] || {}, mindex: mindex || null, brake: brake?.[mode] || null, dayStop: !!daystop, prepared: prepRows.filter(r => r.data?.ok).length, prepTotal: prepRows.length },
    status: { liveTrading: process.env.LIVE_TRADING === 'on', keys: a.hasKeys(), liveAllowed: liveAllowed(ex), lastTick: last },
  }
}

// Vista Totale del Reale: solo il bilancio economico di ogni exchange (risultato, capitale, trade, vincenti, costi) e la somma
async function totalView() {
  const keys = EX_LIST.map(ex => liveKey(ex))
  const [accRows, closed, open] = await Promise.all([
    q(db().from('wt_accounts').select('mode, enabled, balance, start_balance, settings').in('mode', keys)),
    q(db().from('wt_positions').select('mode, pnl, fees, funding, day').in('mode', keys).eq('status', 'closed')),
    q(db().from('wt_positions').select('mode').in('mode', keys).eq('status', 'open')),
  ])
  const n = nyInfo()
  const rows = []
  for (const ex of EX_LIST) {
    const mode = liveKey(ex), acc = accRows.find(r => r.mode === mode)
    const mine = closed.filter(p => p.mode === mode)
    const cap = acc ? await getCapital(mode) : null
    const s = acc ? settingsFor(mode, acc.settings) : null
    const net = mine.reduce((x, p) => x + (p.pnl || 0), 0)
    const fees = mine.reduce((x, p) => x + Math.abs(p.fees || 0), 0)
    const funding = mine.reduce((x, p) => x + (p.funding || 0), 0)
    const wins = mine.filter(p => p.pnl > 0).length
    const today = mine.filter(p => p.day === n.date).reduce((x, p) => x + (p.pnl || 0), 0)
    // capitale dedicato (se usato)
    const capital = s?.capitalMode === 'dedicated' && cap ? { current: cap.current, start: cap.start } : null
    rows.push({ ex, name: exName(ex), missing: !acc, enabled: !!acc?.enabled, n: mine.length, wins, winPct: mine.length ? wins / mine.length * 100 : null, net, today, fees, funding, costs: fees - Math.min(0, funding), open: open.filter(p => p.mode === mode).length, capital })
  }
  const sum = k => rows.reduce((x, r) => x + (r[k] || 0), 0)
  const caps = rows.filter(r => r.capital)
  const total = {
    n: sum('n'), wins: sum('wins'), net: sum('net'), today: sum('today'), fees: sum('fees'), funding: sum('funding'), costs: sum('costs'), open: sum('open'),
    capital: caps.length ? { current: caps.reduce((x, r) => x + (r.capital.current || 0), 0), start: caps.reduce((x, r) => x + (r.capital.start || 0), 0) } : null,
  }
  total.winPct = total.n ? total.wins / total.n * 100 : null
  return { kind: 'live', rows, total, at: Date.now() }
}

// ---------- Simulazione ----------
// Controlli, dati dell'archivio, limiti dell'exchange e indice di attività: comuni a /sim/run, /sim/stream e /sim/compare.
// body.ex = exchange simulato (Bitunix di default): archivio, commissione di liquidazione e margine di mantenimento, leva
// massima, orari del funding, minimo per ordine, titoli operabili e indice di attività sono quelli di quell'exchange.
async function prepareSim(body, phase = () => {}, onSymbol = null) {
  const ex = exParam(body.ex), ad = adapter(ex), X = ad.name
  const isDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
  if (!isDate(body.from) || !isDate(body.to) || body.from > body.to) throw new HttpError(400, 'Periodo non valido')
  const capital = Number(body.capital)
  if (!(capital > 0 && capital < 1e9)) throw new HttpError(400, 'Capitale iniziale non valido')
  const s0 = normalizeSettings(body.settings || {})
  if (!s0.symbols.length) throw new HttpError(400, 'Scegli almeno un titolo')
  // opzione "Solo titoli operabili" (campo onlyBitunix: lista di oggi dell'exchange simulato, la stessa del suo Reale)
  let s = s0, apiExcluded = []
  if (s0.onlyBitunix) {
    const op = await operable(Date.now(), ex)
    apiExcluded = s0.symbols.filter(x => op.check(x)).map(x => ({ symbol: x, why: op.check(x).why }))
    s = { ...s0, symbols: keepOperable(s0.symbols, op) }
    if (!s.symbols.length) throw new HttpError(400, `Nessuno dei titoli scelti è operabile via API su ${X}`)
  }
  const t0 = Date.now()
  phase('carico le candele')
  // 40 giorni prima dell'inizio: preparazione (livelli, volatilità, volume normale) e Analisi (volatilità a 20 giorni).
  // QQQ, SPY e BTC servono solo per l'Analisi.
  const days = await loadDays([...s.symbols, ...EXTRA_SYMBOLS], addDays(body.from, -40), body.to, { onSymbol, ex })
  phase(`preparo i limiti di ${X} e l'indice di mercato`)
  const limits = await ad.limits().catch(() => ({})) // leva massima, margine di mantenimento e orari del funding dell'exchange
  // minimo per ordine dell'exchange (quantità minima e, per Bitget, 5 USDT), come nel Reale
  const pairs = await ad.pairs().catch(() => [])
  const byPerp = new Map(pairs.map(x => [x.symbol, x]))
  const minOrder = {}
  for (const sym of s.symbols) { const pr = byPerp.get(ad.perpOf(sym)); if (pr) minOrder[sym] = { minQty: pr.minQty || 0, minNotional: pr.minNotional || 0, basePrecision: pr.basePrecision ?? 3 } }
  // indice di attività del mercato di ogni giorno, dall'archivio dello stesso exchange (calcola i giorni che mancano)
  await ensureIndex({ budgetMs: 90000, ex }).catch(() => null)
  const raw = await getIndexRaw(ex)
  const mindex = {}
  for (const d of Object.keys(days)) { const x = indexOf(raw, d); if (x) mindex[d] = x }
  // slittamento misurato nel Reale dello stesso exchange, per tipo d'entrata e d'uscita (server/slippage.js; con meno di 5
  // trade di un tipo vale il predefinito). Con l'opzione spenta si usa lo slittamento fisso impostato (s.slip).
  const slipKinds = s.slipLive ? slipValues(await loadLiveSlip(ex)) : null
  // ordine vero dei segnali dell'apertura (dati al secondo: scambi di Bitget o registro del controllo veloce del Reale);
  // i giorni senza dati restano con l'ordine della lista (docs/reale-vs-simulazione.md)
  phase("carico i dati al secondo dell'apertura")
  const orderData = await loadOrderData(ex, body.from, body.to).catch(() => ({}))
  // giorni che il motore simulerà: di borsa, nel periodo, con almeno un titolo scelto con dati (come in runSimulation)
  const inPeriod = Object.keys(days).filter(d => d >= body.from && d <= body.to).sort()
  const simDays = inPeriod.filter(d => isTradingDay(d, weekdayOf(d)) && s.symbols.some(sym => sym in days[d])).length
  return { ex, exName: X, body, s0, s, apiExcluded, days, inPeriod, simDays, t0, loadMs: Date.now() - t0, opts: { from: body.from, to: body.to, capital, limits, mindex, story: true, minOrder, slipKinds, orderData } }
}
function simPayload(p, r) {
  const MAX_TRADES = 4000
  // titoli scelti che hanno davvero dati nel periodo (senza decomprimere niente)
  const withData = p.s.symbols.filter(sym => p.inPeriod.some(d => sym in p.days[d]))
  return { ...r, ex: p.ex, exName: p.exName, slipKinds: p.opts.slipKinds, trades: r.trades.slice(-MAX_TRADES), tradesCut: Math.max(0, r.trades.length - MAX_TRADES), settings: p.s0, symbolsUsed: p.s.symbols, apiExcluded: p.apiExcluded, symbolsWithData: withData, ms: { load: p.loadMs, run: Date.now() - p.t0 - p.loadMs } }
}

// Confronto: la stessa simulazione (stesse impostazioni e stesso periodo) su ogni exchange, solo i numeri principali
async function simCompare(body) {
  const out = []
  for (const ex of EX_LIST) {
    try {
      const p = await prepareSim({ ...body, ex })
      const r = runSimulation(p.days, p.s, { ...p.opts, story: false, analysis: false })
      const withData = p.s.symbols.filter(sym => p.inPeriod.some(d => sym in p.days[d]))
      out.push({
        ex, name: p.exName, firstDay: r.firstDay, lastDay: r.lastDay, days: r.days, daysWithTrades: r.daysWithTrades,
        n: r.n, wins: r.wins, winPct: r.n ? r.wins / r.n * 100 : null, net: r.net, pct: r.pct, final: r.final, pf: r.pf,
        fees: r.fees, funding: r.funding, slippage: r.slippage, costs: r.costs, liquidations: r.liquidations, maxDDPct: r.maxDDPct,
        symbols: p.s.symbols.length, withData: withData.length, excluded: p.apiExcluded.length, skips: r.skips.slice(0, 6),
      })
    } catch (e) { out.push({ ex, name: exName(ex), error: e.message }) }
  }
  return { from: body.from, to: body.to, capital: Number(body.capital), list: out }
}

// Simulazione in streaming (NDJSON, una riga JSON per evento) per la sfera animata, mentre il calcolo gira:
// { t: 'phase', msg } · { t: 'load', sym, days, done, total } (un titolo caricato) · { t: 'start', total } ·
// { t: 'prep', p, day } (preparazione delle candele) · { t: 'days', list: [giorno…] } · { t: 'result', result } · { t: 'error', error }
// Il calcolo si ferma un attimo solo ogni ~100 ms per spedire i giorni pronti (accorpati); la grafica non lo rallenta mai.
// Se il browser chiude la richiesta (Annulla), il calcolo si interrompe.
const r2 = x => Math.round(x * 100) / 100
const dayEvent = ({ row, trades }) => ({
  day: row.day, n: row.n, pnl: r2(row.pnl), balance: r2(row.balance),
  trades: trades.map(t => ({ symbol: t.symbol, side: t.side, kmin: t.kmin, opened_at: t.opened_at, closed_at: t.closed_at, pnl: r2(t.pnl), path: t.path })),
  skipped: (row.skipped || []).slice(0, 14).map(([sym, min]) => [sym, min]),
})
async function streamSim(req, res, url) {
  res.statusCode = 200
  res.setHeader('content-type', 'application/x-ndjson; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-accel-buffering', 'no')
  let closed = false
  res.on('close', () => { if (!res.writableEnded) closed = true })
  const send = obj => { if (!closed) res.write(JSON.stringify(obj) + '\n') }
  const pause = () => new Promise(r => setImmediate(r))
  try {
    requireAdmin(req)
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
    send({ t: 'phase', msg: 'controllo le impostazioni' })
    const p = await prepareSim(body, msg => send({ t: 'phase', msg }), x => send({ t: 'load', ...x }))
    if (closed) return res.end()
    send({ t: 'start', total: p.simDays })
    await pause()
    const g = simulationSteps(p.days, p.s, p.opts)
    let buf = [], last = Date.now(), x
    for (;;) {
      x = g.next()
      if (x.done) break
      const prep = x.value.prep !== undefined
      if (!prep) buf.push(dayEvent(x.value))
      if (Date.now() - last >= 100) {
        if (prep) send({ t: 'prep', p: Math.round(x.value.prep * 1000) / 1000, day: x.value.day })
        else { send({ t: 'days', list: buf }); buf = [] }
        await pause() // lascia partire i dati verso il browser e sente un eventuale annullamento
        last = Date.now()
        if (closed) { g.return(); return res.end() }
      }
    }
    if (buf.length) send({ t: 'days', list: buf })
    send({ t: 'result', result: simPayload(p, x.value) })
  } catch (e) {
    send({ t: 'error', error: e.message, status: e.status || 500 })
  }
  res.end()
}

const followLiq = opt => waitUntil(runFollow(opt).catch(e => console.error('liquidità, controllo ogni secondo', e.message)))
// Prova (conto finto): stesso controllo ogni secondo, con il suo turno. Non invia ordini
const followProva = opt => waitUntil(runPaper(opt).catch(e => console.error('prova, controllo ogni secondo', e.message)))

liqAuto.opened = () => followLiq({ wait: true })

async function liqRoute(m, path, body, url) {
  const sym = String(body.symbol || url.searchParams.get('symbol') || '').toUpperCase()
  if (m === 'GET') {
    if (path === '/liq/view') { const v = await liqView(); if (v.follow && !v.follow.fresh) followLiq(); return v }
    if (path === '/liq/chart') return liqChart(sym, url.searchParams.get('sig'))
    if (path === '/liq/titles') return liqTitles()
    if (path === '/liq/notices') return notices(sym)
    if (path === '/liq/price') return liqPrice(sym)
    if (path === '/liq/signals') { const [signals, auto] = await Promise.all([signalHistory(), autoHistory()]); return { signals, auto } }
    if (path === '/liq/auto') return autoInfo()
    if (path === '/liq/prova') { const v = await paperView(); if (!v.fresh) followProva(); return v }
    if (path === '/liq/prova/plan') return paperPlan(sym, url.searchParams.get('sig'))
    if (path === '/liq/prova/trades') return paperTrades(url.searchParams.get('run'))
  } else if (m === 'POST') {
    if (path === '/liq/watch') return setWatch(sym, body.watch === null ? null : body.watch || {})
    if (path === '/liq/alerts') return setAlerts(body.alerts)
    if (path === '/liq/settings') return { settings: await saveLiqSettings(body.settings || {}) }
    if (path === '/liq/exit/apply') { const r = await applyExit(); if (r.live) followLiq(); if (r.paper) followProva(); return r }
    if (path === '/liq/preview') return preview(body)
    if (path === '/liq/open') { const r = await openTrade(body); if (r.trade?.rule) followLiq({ wait: true }); return r }
    if (path === '/liq/hand') { const t = await setHand(body.id, body.on === true); if (!t.hand) followLiq({ wait: true }); return { trade: t } }
    if (path === '/liq/auto') return setAuto(body.mode, body.confirm)
    if (path === '/liq/closeall') return closeAll()
    if (path === '/liq/close') return { trade: await closeTrade(body.id) }
    if (path === '/liq/prova/open') { const r = await openPaper(body); if (r.pos) followProva({ wait: true }); return r }
    if (path === '/liq/prova/move') return movePaper(body.id, body.stop)
    if (path === '/liq/prova/check') { const r = await checkPaper(body.id); if (!r.closed) followProva(); return r }
    if (path === '/liq/prova/auto') return autoPaper(body.id)
    if (path === '/liq/prova/close') return closePaper(body.id)
    if (path === '/liq/prova/reset') { await resetPaper(body.confirm); return paperView() }
    if (path === '/liq/move') return { trade: await moveTrade(body.id, body) }
  }
  return null
}

// ---------- Router ----------
async function route(req, url) {
  const m = req.method
  const path = '/' + (url.searchParams.get('route') || url.pathname.replace(/^\/api\/?/, '')).replace(/\/+$/, '')
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})

  if (path === '/health') return { ok: true, at: Date.now(), ws: typeof globalThis.WebSocket === 'function' } // ws: il flusso di Bitunix si può usare

  // ---- Controllo ogni minuto e controllo veloce (cron-job.org) ----
  // Sezione Liquidità: stessa chiamata ma giro separato, in background e con il suo blocco. Apertura USA ha la precedenza:
  // negli orari di borsa Liquidità comincia solo quando il controllo della strategia ha finito.
  if (path === '/cron/tick') {
    requireCron(req, url)
    const job = tick(), liq = () => runLiquidity().catch(e => console.error('liquidità', e.message))
    waitUntil(strategyHours() ? job.then(liq, liq) : liq())
    // posizioni di Liquidità con «Pareggio e segui»: controllo ogni secondo, da subito (senza posizioni finisce qui)
    followLiq()
    followProva()
    return job
  }
  // Controllo veloce dell'apertura (cron-job.org 9:29 e 9:41 New York): risponde subito e continua a lavorare
  // in background fino a ~12 minuti (waitUntil, entro il limite di 800 s delle funzioni Vercel Pro)
  if (path === '/cron/fast') {
    requireCron(req, url)
    // ogni chiamata resta nel registro del giorno (fast:runs:<giorno>), non solo l'ultima
    const save = async r => {
      await setMeta('last:fast', r)
      const k = `fast:runs:${r.day || nyInfo().date}`
      await setMeta(k, [...((await getMeta(k)) || []), r].slice(-10))
    }
    const job = fastEntries().then(r => save({ at: Date.now(), ...r })).catch(e => save({ at: Date.now(), error: e.message }))
    waitUntil(job)
    return { started: true, at: Date.now() }
  }

  // ---- Notifiche push ----
  if (path === '/push/key') return { key: process.env.VAPID_PUBLIC_KEY?.trim() || null }

  if (path === '/push/subscribe' && m === 'POST') {
    const sub = body.subscription
    if (!sub?.endpoint?.startsWith('https://') || sub.endpoint.length > 1000 || !sub.keys?.p256dh || !sub.keys?.auth) throw new HttpError(400, 'Iscrizione non valida')
    return subscribe(body, isAdmin(req))
  }

  if (path === '/push/unsubscribe' && m === 'POST') {
    if (body.endpoint) await q(db().from('wt_subs').delete().eq('endpoint', body.endpoint))
    return { ok: true }
  }

  if (path === '/push/status' && m === 'POST') return pushStatus(body.endpoint)
  if (path === '/push/ack' && m === 'POST') return ackPush(body.ack)

  if (path === '/push/test' && m === 'POST') {
    const r = await testPush(body.endpoint)
    if (!r) throw new HttpError(404, 'Iscrizione non trovata: spegni e riaccendi le notifiche')
    return r
  }

  // ---- Strategia (solo con il codice di controllo) ----
  if (path === '/admin/check') { requireAdmin(req); return { ok: true } }

  if (path === '/strategy' && m === 'GET') {
    requireAdmin(req)
    return strategyView(keyParam(url.searchParams.get('ex')))
  }
  // Totale del Reale: bilancio economico per exchange e sommato (senza elenco dei trade)
  if (path === '/strategy/total' && m === 'GET') {
    requireAdmin(req)
    return totalView()
  }

  if (path === '/strategy/settings' && m === 'POST') {
    requireAdmin(req)
    const mode = keyParam(body.ex), ex = exOf(mode)
    if (!(await q(db().from('wt_accounts').select('mode').eq('mode', mode).maybeSingle()))) throw missingAccount(mode)
    const patch = { updated_at: Date.now() }
    if (body.settings) patch.settings = settingsFor(mode, body.settings)
    // niente leva più alta della leva massima dell'exchange per i titoli scelti
    if (patch.settings) {
      const lim = await adapter(ex).limits().catch(() => ({}))
      const over = patch.settings.symbols.filter(x => lim[x]?.maxLev && patch.settings.leverage > lim[x].maxLev)
      if (over.length) throw new HttpError(400, `Leva ${patch.settings.leverage}x oltre il massimo di ${exName(ex)} per ${over.map(x => `${x} (${lim[x].maxLev}x)`).join(', ')}`)
    }
    if (typeof body.enabled === 'boolean') patch.enabled = body.enabled
    await q(db().from('wt_accounts').update(patch).eq('mode', mode))
    // capitale dedicato: una cifra nuova diventa il nuovo punto di partenza (con storico); riavvio dopo lo stop per perdita
    if (patch.settings) {
      await syncCapitalSetting(mode, patch.settings)
      // nome della configurazione attiva in questa scheda (solo quando si preme Salva in questa scheda)
      const name = String(body.name || '').trim().slice(0, 80) || 'personalizzata'
      await setMeta(`active:${mode}`, { name, presetId: body.presetId ?? null, edited: !!body.edited, at: Date.now() })
    }
    if (body.enabled === true) await restartCapital(mode)
    return strategyView(mode)
  }

  if (path === '/strategy/close' && m === 'POST') {
    requireAdmin(req)
    const mode = keyParam(body.ex)
    const r = await closeManual(mode, body.id ? Number(body.id) : null)
    return { ...r, view: await strategyView(mode) }
  }

  // Ricontrollo dei titoli non operabili via API: rilegge le coppie dell'exchange e toglie i segni del suo Reale
  // (al prossimo segnale si riprova davvero)
  if (path === '/strategy/operable/recheck' && m === 'POST') {
    requireAdmin(req)
    const mode = keyParam(body.ex), ex = exOf(mode)
    await adapter(ex).resetPairs()
    await clearMarks(body.symbol ? String(body.symbol) : null, ex)
    return strategyView(mode)
  }

  // ---- Simulazione (solo con il codice di controllo) ----
  // archivio per exchange (?ex=bitunix|bitget)
  if (path === '/sim/status' && m === 'GET') { requireAdmin(req); return archiveStatus(exParam(url.searchParams.get('ex'))) }

  if (path === '/sim/fill' && m === 'POST') {
    requireAdmin(req)
    const ex = exParam(body.ex)
    const r = await fillArchive({ budgetMs: 150000, source: 'manual', ex })
    if (!r.busy) r.index = await ensureIndex({ budgetMs: 60000, ex }).catch(e => ({ error: e.message }))
    return { ...r, status: r.busy ? null : await archiveStatus(ex) }
  }

  // Bitunix e Bitget affiancati: stesse impostazioni, stesso periodo
  if (path === '/sim/compare' && m === 'POST') {
    requireAdmin(req)
    return simCompare(body)
  }

  if (path === '/sim/run' && m === 'POST') {
    requireAdmin(req)
    const p = await prepareSim(body)
    const r = runSimulation(p.days, p.s, p.opts)
    return simPayload(p, r)
  }

  // ---- Valore minimo di un ordine per titolo (quantità minima di Bitunix × prezzo attuale), in cache per un'ora ----
  // Per exchange (?ex=bitunix|bitget): quantità minima × prezzo dell'exchange, e il valore minimo dell'ordine se l'exchange ne ha uno
  if (path === '/minnotional' && m === 'GET') {
    const ex = exParam(url.searchParams.get('ex')), a = adapter(ex), key = `mins${exSuffix(ex)}`
    const c = await getMeta(key)
    if (c && Date.now() - c.at < 3600000) return { ex, mins: c.mins, at: c.at }
    const pairs = await a.pairs()
    const byPerp = Object.fromEntries(pairs.map(p => [p.symbol, p]))
    const perps = STRATEGY_SYMBOLS.map(x => a.perpOf(x)).filter(x => x && byPerp[x])
    const tk = await a.tickers(perps)
    const mins = {}
    for (const sym of STRATEGY_SYMBOLS) {
      const perp = a.perpOf(sym), pair = byPerp[perp], px = tk[perp]?.last
      if (pair && px) mins[sym] = +Math.max(Math.max(pair.minQty || 0, 10 ** -(pair.basePrecision ?? 3)) * px, pair.minNotional || 0).toFixed(4)
    }
    await setMeta(key, { at: Date.now(), mins }).catch(() => {})
    return { ex, mins, at: Date.now() }
  }

  // ---- Spread e profondità registrati alle 9:30–9:35 (mediana per titolo degli ultimi giorni di borsa) ----
  if (path === '/spreads' && m === 'GET') {
    requireAdmin(req)
    const n = Math.min(Math.max(+url.searchParams.get('days') || 20, 1), 120)
    const dates = []
    for (let d = nyInfo().date; dates.length < n && d > '2026-11-01'; d = addDays(d, -1)) if (isTradingDay(d, weekdayOf(d))) dates.push(d)
    return { days: dates, symbols: await spreadSummary(dates) }
  }

  // Confronto serale Reale · Simulazione (server/compare.js, docs/dati-dal-vivo.md). Senza giorno: elenco dei giorni
  // con il riepilogo; con ?day=YYYY-MM-DD il confronto completo trade per trade. POST /strategy/compare/run { day } lo rifà.
  if (path === '/strategy/compare' && m === 'GET') {
    requireAdmin(req)
    const ex = exParam(url.searchParams.get('ex'))
    const day = url.searchParams.get('day')
    if (day) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, 'Giorno non valido')
      return (await getMeta(cmpKey(ex, day))) || { day, ex, missing: true }
    }
    // cmp:<giorno> = Bitunix (il giorno comincia con una cifra), cmp:<exchange>:<giorno> = gli altri
    const rows = await q(db().from('wt_meta').select('key, day:value->day, at:value->at, live:value->modes->live->sim, liveReal:value->modes->live->real').like('key', ex === DEFAULT_EX ? 'cmp:2%' : `cmp:${ex}:%`))
    return { days: rows.map(r => ({ day: r.day, at: r.at, live: r.live ? { sim: r.live, real: r.liveReal } : null })).sort((a, b) => (a.day < b.day ? 1 : -1)) }
  }
  if (path === '/strategy/compare/run' && m === 'POST') {
    requireAdmin(req)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.day || '')) throw new HttpError(400, 'Giorno non valido')
    return compareDay(body.day, { budgetMs: 200000, today: nyInfo().date, ex: exParam(body.ex) })
  }

  // Grafico della giornata di una posizione del Reale: la posizione, le impostazioni del conto e le candele da 1 minuto
  // del suo exchange (Bitunix: dall'archivio, per la giornata in corso o non ancora archiviata da Bitunix; gli altri exchange:
  // dalle loro API), dalle 9:00 alle 16:30 di New York. Solo lettura.
  if (path === '/strategy/day' && m === 'GET') {
    requireAdmin(req)
    const id = Number(url.searchParams.get('id'))
    if (!(id > 0)) throw new HttpError(400, 'Posizione non valida')
    const p = await q(db().from('wt_positions').select('*').eq('id', id).maybeSingle())
    if (!p || !isAccount(p.mode)) throw new HttpError(404, 'Posizione non trovata')
    const acc = await q(db().from('wt_accounts').select('settings').eq('mode', p.mode).maybeSingle())
    const ad = adapterOf(p.mode), perp = ad.perpOf(p.symbol)
    let bars = [], source = 'archivio'
    if (ad.id === DEFAULT_EX) {
      bars = p.status === 'closed' ? await dayBars(p.symbol, p.day).catch(() => []) : []
      if (!bars.length && perp) {
        const start = nyTs(p.day, 540), end = Math.min(Date.now(), nyTs(p.day, 990))
        const n = Math.max(1, Math.ceil((end - start) / 60000) + 1)
        bars = (await klinesBack(perp, '1m', Math.min(n, 460), { endTime: end }).catch(() => [])).filter(b => b.t >= start && b.t < nyTs(p.day, 990))
        source = 'Bitunix'
      }
    } else if (perp) { bars = await ad.dayBars(p.symbol, p.day); source = ad.name }
    let price = null
    if (p.status === 'open' && perp) price = (await ad.tickers([perp]).catch(() => ({})))[perp]?.last ?? null
    return { position: p, settings: settingsFor(p.mode, acc?.settings), bars, source, price, at: Date.now() }
  }

  if (path === '/sim/day' && m === 'GET') {
    requireAdmin(req)
    const sym = url.searchParams.get('symbol'), day = url.searchParams.get('day') || ''
    if (!STRATEGY_SYMBOLS.includes(sym) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, 'Parametri non validi')
    return { symbol: sym, day, bars: await dayBars(sym, day, exParam(url.searchParams.get('ex'))) }
  }

  // ---- Impostazioni salvate (le stesse per Reale e Simulazione) ----
  if (path === '/presets' && m === 'GET') {
    requireAdmin(req)
    const rows = await q(db().from('wt_presets').select('*').order('created_at', { ascending: false }))
    const def = rows.find(r => r.is_default)
    const act = await Promise.all(ACCOUNT_KEYS.map(k => getMeta(`active:${k}`)))
    return { presets: rows, defaults: def ? normalizeSettings(def.settings) : normalizeSettings(STRATEGY_DEFAULTS), defaultId: def?.id ?? null, active: Object.fromEntries(ACCOUNT_KEYS.map((k, i) => [k, act[i] || null])) }
  }

  if (path === '/presets' && m === 'POST') {
    requireAdmin(req)
    const name = String(body.name || '').trim().slice(0, 60)
    if (!name) throw new HttpError(400, 'Dai un nome alle impostazioni')
    // stesso nome: si sovrascrive solo con conferma (overwrite). Sovrascrivere non cambia mai il Reale:
    // le loro impostazioni sono una copia, che cambia solo premendo Salva nella loro pagina.
    const same = await q(db().from('wt_presets').select('id').eq('name', name))
    if (same.length && body.overwrite !== true) {
      const act = await Promise.all(ACCOUNT_KEYS.map(k => getMeta(`active:${k}`)))
      const ids = same.map(x => x.id)
      return { exists: true, id: ids[0], activeIn: ACCOUNT_KEYS.filter((k, i) => ids.includes(act[i]?.presetId) || act[i]?.name === name).map(acctName) }
    }
    if (same.length) await q(db().from('wt_presets').update({ settings: normalizeSettings(body.settings || {}), created_at: Date.now() }).eq('id', same[0].id))
    else await q(db().from('wt_presets').insert({ name, settings: normalizeSettings(body.settings || {}), created_at: Date.now() }))
    return { ok: true, overwritten: !!same.length }
  }

  if (path === '/presets/delete' && m === 'POST') {
    requireAdmin(req)
    await q(db().from('wt_presets').delete().eq('id', Number(body.id)))
    return { ok: true }
  }

  if (path === '/presets/default' && m === 'POST') {
    requireAdmin(req)
    // id = null → si torna alle impostazioni di default originali
    await q(db().from('wt_presets').update({ is_default: false }).eq('is_default', true))
    if (body.id) await q(db().from('wt_presets').update({ is_default: true }).eq('id', Number(body.id)))
    return { ok: true }
  }

  // ---- Sezione Liquidità (solo con il codice di controllo; docs/liquidita.md) ----
  if (path.startsWith('/liq/')) {
    requireAdmin(req)
    const r = await asLiq('pos', () => liqRoute(m, path, body, url)) // richieste a Bitunix nel limite comune (server/rate.js)
    if (r) return r
  }

  // ---- Comandi admin per test ----
  if (path === '/admin/tick' && m === 'POST') { requireAdmin(req); return tick() }
  throw new HttpError(404, 'Non trovato')
}

export default async function handler(req, res) {
  const url = new URL(req.url, `https://${req.headers.host || 'localhost'}`)
  const path = '/' + (url.searchParams.get('route') || url.pathname.replace(/^\/api\/?/, '')).replace(/\/+$/, '')
  if (path === '/sim/stream' && req.method === 'POST') return streamSim(req, res, url)
  res.setHeader('content-type', 'application/json; charset=utf-8')
  try {
    const out = await route(req, url)
    if (out && out.__cache) {
      res.setHeader('cache-control', `public, s-maxage=${out.__cache}, stale-while-revalidate=${out.__cache * 2}`)
      delete out.__cache
    } else res.setHeader('cache-control', 'no-store')
    res.status(200).send(JSON.stringify(out))
  } catch (e) {
    res.setHeader('cache-control', 'no-store')
    res.status(e.status || 500).send(JSON.stringify({ error: e.message }))
  }
}
