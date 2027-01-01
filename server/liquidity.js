// Sezione Liquidità lato server (tutti i titoli di Bitunix, solo a 5 minuti, contesto a 1 e 4 ore): sorveglianza, storico dei segnali, notifiche e dati della pagina.
// Regole in docs/liquidita.md. Tutto in wt_meta con prefisso `liq:` (nessuna tabella nuova):
//  liq:watch { TITOLO: regole } titoli seguiti · liq:list { v, at } elenco consigliato già aggiunto (una volta sola) · liq:state:<titolo> stato del motore · liq:sig:<ora>:<titolo>:<tipo> storico dei segnali ·
//  liq:devices iscritti di prima (ora tutti in wt_subs, server/push.js) · liq:settings · liq:tr:* e liq:pos (server/liquidity-orders.js).
// Apertura USA ha la precedenza: questo giro parte dalla rotta del controllo ogni minuto ma fuori dal suo blocco, dopo di lui
// negli orari di borsa; tra le 9:25 e le 10:05 di New York fa al massimo una richiesta di dati al secondo.
import { klines, allTickers, market24, bookNow } from './bitunix.js'
import { db, q, getMeta, setMeta } from './db.js'
import { notifyAll } from './push.js'
import { asLiq, usaBusy, cleanSlots } from './rate.js'
import { F, followState, STALE } from './liquidity-follow.js'
import { autoSignal, autoTick, getAuto } from './liquidity-auto.js'
import { replaySignals, replayMap, replayOf } from './liquidity-replay.js'
import { P as PV, paperGhosts, rulePaper } from './liquidity-paper.js'
import { nyInfo } from './session.js'
import { ASSET_MAP } from '../shared/assets.js'
import { isTradingDay } from '../shared/opening.js'
import { STARTERS, GROUPS, groupOf, nameOf, isShut, isUsa } from '../shared/titles.js'
import { getPairs } from './pairs.js'
import { advance, atrOf, cleanWatch, cleanLiqSettings, followOutcome, settleSignal, muteWhy, cashbackR, exitOf, rangeInfo, inScope, LIQ_TF, TF_MS, KINDS, ADVICE, WATCH_DEFAULTS } from '../shared/liquidity.js'
import { D as O, guard, tradesView, ruleTrades, getLiqSettings, apiBlocked, ordersAllowed, exitSlip, LiqError } from './liquidity-orders.js'

export const MAX_WATCH = 40
const WATCH = 'liq:watch', LIST = 'liq:list', STATE = 'liq:state:', SIG = 'liq:sig:', LOCK = 'liq:lock'
const BARS = 400
const LATE = 6 * 60000 // niente avvisi vecchi dopo un'interruzione
const sleep = ms => new Promise(r => setTimeout(r, ms))
const short = p => p.replace(/USDT$/, '')
const isStock = perp => perp !== 'BTCUSDT' && !!ASSET_MAP[short(perp)]
export const openingNow = (i = nyInfo()) => isTradingDay(i.date, i.isWeekday) && i.minutes >= 565 && i.minutes <= 605
// orari in cui il controllo ogni minuto lavora per la strategia: Liquidità parte dopo di lui (altrimenti insieme)
export const strategyHours = (i = nyInfo()) => i.isWeekday && i.minutes >= 470 && i.minutes < 995

// Titoli seguiti. La prima volta si aggiungono quelli consigliati ai titoli che c'erano già; poi l'elenco lo cambia solo Lorenzo
export async function getWatch() {
  const [rows, list] = await Promise.all([getMeta(WATCH), getMeta(LIST)]), all = Object.fromEntries(Object.entries(rows || {}).map(([k, w]) => [k, cleanWatch({}, w)]))
  if (list) return all
  const seeded = { ...Object.fromEntries(STARTERS.map(k => [k, all[k] || cleanWatch()])), ...all }
  await setMeta(WATCH, seeded)
  await setMeta(LIST, { v: 1, at: Date.now() })
  return seeded
}

// ---------- Candele (tenute in memoria: si scarica solo quello che manca) ----------
const mem = new Map()
let nextAt = 0
async function pace() {
  const gap = openingNow() ? 1000 : 250, t = Math.max(Date.now(), nextAt)
  nextAt = t + gap
  if (t > Date.now()) await sleep(t - Date.now())
}
async function closedBars(perp, tf, n, now = Date.now()) {
  const ms = TF_MS[tf], want = Math.floor(now / ms) * ms - ms, key = `${perp}|${tf}`
  let have = mem.get(key) || []
  if (have.at(-1)?.t >= want && have.length >= Math.min(n, 150)) return have.slice(-n)
  await pace()
  const page = (await klines(perp, tf, 200)).filter(b => b.t <= want)
  const joined = have.length && page.length && have.at(-1).t >= page[0].t
  let out = joined ? [...have.filter(b => b.t < page[0].t), ...page] : page
  if (!joined && n > 200 && page.length >= 150) { await pace(); out = [...(await klines(perp, tf, 200, { endTime: page[0].t - 1 })).filter(b => b.t < page[0].t), ...page] }
  out = out.slice(-BARS)
  mem.set(key, out)
  if (mem.size > 400) mem.delete(mem.keys().next().value)
  return out.slice(-n)
}
// Candela in corso: solo per mostrarla e per capire se un segnale è già finito, mai per riconoscere le mosse
async function liveBar(perp, tf, after) {
  try { await pace(); return (await klines(perp, tf, 2)).filter(b => b.t > after).at(-1) || null } catch { return null }
}
async function load(perp, tf) {
  const [bars, b1h, b4h] = [await closedBars(perp, tf, BARS), await closedBars(perp, '1h', 200), await closedBars(perp, '4h', 200)]
  return { bars, b1h, b4h }
}
// prezzi e scambi di tutti i titoli: una richiesta, riusata per un paio di secondi
let market = { at: 0, v: {} }
async function markets() { if (Date.now() - market.at > 2500) market = { v: await market24(), at: Date.now() }; return market.v }
const near = (zones, price, n = 6) => [1, -1].flatMap(s => zones.filter(z => z.side === s).sort((a, b) => Math.abs(a.lo - price) - Math.abs(b.lo - price)).slice(0, n))

async function outcomes(ids, bars, tf) {
  const open = []
  for (const id of ids || []) {
    const sg = await getMeta(SIG + id)
    if (!sg || sg.outcome) continue
    await setMeta(SIG + id, followOutcome(sg, bars, tf))
    if (!sg.outcome) open.push(id)
  }
  return open
}

// Fa avanzare un titolo fino all'ultima candela chiusa e salva lo stato. Restituisce i segnali e gli eventi nuovi.
export async function refresh(perp, w, { minRR, now = Date.now() }) {
  const row = await getMeta(STATE + perp), d = await load(perp, w.tf)
  if (d.bars.length < 80) { await setMeta(STATE + perp, { ...(row || {}), at: now, tried: now, err: 'poche candele disponibili su Bitunix' }); return { fresh: [], infos: [] } }
  const r = advance(row?.eng || null, d.bars, { ...d, stock: isStock(perp), manual: w.manual, minRR, tf: w.tf })
  const price = d.bars.at(-1).c, fresh = []
  // esito dei segnali ancora aperti
  const open = await outcomes(row?.open, d.bars, w.tf)
  for (const s of r.signals.filter(x => !x.warm)) {
    const id = `${s.t + TF_MS[w.tf]}:${perp}:${s.kind}`, sg = { ...s, id, symbol: perp, tf: w.tf, at: s.t + TF_MS[w.tf], outcome: null, R: null }
    sg.nt = [...muteWhy(w, sg, isShut(perp, sg.at)), ...(Date.now() - sg.at < LATE ? [] : ['tardi'])] // motivi per cui non avvisa; vuoto = avvisa
    delete sg.warm
    // la riga ha una chiave unica: se un altro giro l'ha già scritta non si avvisa due volte
    if ((await db().from('wt_meta').insert({ key: SIG + id, value: sg })).error) continue
    open.push(id); fresh.push(sg)
  }
  const warm = [...(row?.eng?.tf === r.state.tf ? row?.warm || [] : []), ...r.signals.filter(x => x.warm)].slice(-12)
  await setMeta(STATE + perp, {
    eng: r.state, open, warm, at: now, err: null, price, atr: r.atr, zones: near(r.zones, price), ranges: r.ranges,
  })
  return { fresh, infos: r.infos.filter(x => !x.warm), price, zones: r.zones, atr: r.atr }
}

// Segnali ancora aperti: ogni minuto si guarda anche il prezzo attuale, senza aspettare la chiusura della candela
async function settleByPrice(watch) {
  const states = await allStates(), ids = Object.entries(states).filter(([p]) => watch[p]).flatMap(([, st]) => st.open || [])
  if (!ids.length) return 0
  const [rows, prices] = await Promise.all([q(db().from('wt_meta').select('key, value').in('key', ids.slice(0, 200).map(id => SIG + id))), allTickers()])
  const done = new Set()
  for (const { key, value: g } of rows) {
    if (!g || !recentlyFollowed(g)) continue
    const x = settleSignal(g, { price: prices[g.symbol] })
    if (!x.outcome) continue
    if (!g.outcome) await setMeta(key, x)
    done.add(g.id)
  }
  for (const [p, st] of Object.entries(states)) if (st.open?.some(id => done.has(id))) await setMeta(STATE + p, { ...st, open: st.open.filter(id => !done.has(id)) })
  return done.size
}
// il prezzo da solo basta a decidere l'esito se le candele prima sono già state guardate (niente buchi dopo un'interruzione)
const recentlyFollowed = (g, now = Date.now()) => now - Math.max(g.checkedT || 0, g.t) < 3 * TF_MS[g.tf || '5m']

// ---------- Notifiche ----------
const px = p => (p >= 1000 ? p.toFixed(1) : p >= 100 ? p.toFixed(2) : p >= 1 ? p.toFixed(3) : p.toPrecision(4))
const guide = k => `/liquidita?tab=guida&k=${k}`
export function signalPayload(sg, { minRR, blocked = null }) {
  const K = KINDS[sg.kind], side = sg.side > 0 ? 'LONG' : 'SHORT'
  const rr = sg.good ? `R:R netto ${sg.rr.toFixed(1)}` : `POCO CONVENIENTE: R:R netto ${sg.rr.toFixed(1)}, sotto ${minRR}`
  return {
    title: `${short(sg.symbol)} · ${ADVICE[sg.advice]} · voto ${sg.grade}`,
    body: `${K.label} ${side}: ${K.what} (${sg.level.name}, ${px((sg.level.lo + sg.level.hi) / 2)}). Mossa ${sg.truth === 'falsa' ? 'FALSA, rientrata' : 'VERA, accettata'}.\n`
      + `Entrata ${px(sg.entry)} · stop ${px(sg.stop)} · target ${px(sg.targets[0].p)}${sg.targets[0].est ? ' (stima)' : ''} · ${rr}.\nPerché: ${sg.reason}.${sg.note ? ` ${sg.note}` : ''}${blocked ? ' Solo avviso: Bitunix non permette ordini via API.' : ''}`,
    url: `/liquidita?s=${sg.symbol}&sig=${encodeURIComponent(sg.id)}`, tag: `liq-${sg.symbol}-${sg.at}`, actions: [{ action: 'guide', title: 'Cos\'è?' }], guide: guide(sg.kind),
  }
}
export function infoPayload(perp, x, tf) {
  const at = x.t + TF_MS[tf], url = `/liquidita?s=${perp}&t=${x.t}`, actions = [{ action: 'guide', title: 'Cos\'è?' }]
  if (x.type === 'range') {
    const r = x.range, i = rangeInfo(r)
    return { title: `${short(perp)}: range riconosciuto`, body: `Bordo basso ${px(r.bot.lo)}–${px(r.bot.hi)}, bordo alto ${px(r.top.lo)}–${px(r.top.hi)} · alto ${i.pct.toFixed(2)}%${i.narrow ? ' · STRETTO rispetto ai costi' : ''}. Lo seguo: ti avviso quando la mossa è fatta.`, url, tag: `liqr-${perp}-${at}`, actions, guide: guide('range') }
  }
  if (x.type === 'sweep') return { title: `${short(perp)}: sweep in corso, aspetto la conferma`, body: `Bucato ${x.level.name} (${px(x.level.lo)}). Non è un'entrata: decide la candela dopo.`, url, tag: `liqs-${perp}`, actions, guide: guide('sweep') }
  return { title: `${short(perp)}: setup annullato`, body: `${x.level.name} (${px(x.level.lo)}): ${x.why}.`, url, tag: `liqs-${perp}`, actions, guide: guide('sweep') }
}
// Più avvisi dello stesso minuto: una notifica sola con l'elenco. list = [{ sg }] segnali o [{ perp, pay }] altri eventi
export function groupSignals(list, { minRR, blocked = {} }) {
  if (!list.length) return []
  if (list.length === 1) return [signalPayload(list[0], { minRR, blocked: blocked[list[0].symbol] })]
  const l = [...list].sort((a, b) => a.grade.localeCompare(b.grade) || b.rr - a.rr), names = [...new Set(l.map(g => short(g.symbol)))]
  return [{ title: `${l.length} segnali: ${names.slice(0, 6).join(', ')}${names.length > 6 ? '…' : ''}`, body: l.map(g => `${short(g.symbol)} ${g.side > 0 ? 'LONG' : 'SHORT'}, voto ${g.grade}: ${KINDS[g.kind].label}, ${g.good ? `R:R ${g.rr.toFixed(1)}` : 'poco conveniente'}`).join('\n'), url: `/liquidita?s=${l[0].symbol}`, tag: `liq-${Math.max(...l.map(g => g.at))}` }]
}
export const groupInfos = l => (l.length < 2 ? l : [{ title: `Liquidità: ${l.length} aggiornamenti`, body: l.map(x => x.title).join('\n'), url: '/liquidita', tag: l[0].tag }])
export const pushAll = notifyAll // stessi dispositivi delle operazioni; non lancia mai errori
O.notify = p => pushAll([{ ...p, url: p.perp ? `/liquidita?s=${p.perp}` : '/liquidita' }]).catch(() => {})
O.context = async perp => {
  const w = (await getWatch())[perp]
  const c = await compute(perp, LIQ_TF, w)
  return { zones: c.zones, atr: c.atr, bars: c.bars }
}

// ATR a 5 minuti (14 candele chiuse) in % del prezzo per il controllo ogni secondo: si aggiorna in sottofondo, senza farlo aspettare
const atr5 = new Map()
F.atr = async perp => {
  const now = Date.now(), want = Math.floor(now / 300000) * 300000, x = atr5.get(perp) || { at: 0, v: null, next: 0 }
  if (x.at < want && now >= x.next && now - want > 3000) {
    atr5.set(perp, { ...x, next: now + 10000 })
    asLiq('candele', () => closedBars(perp, '5m', 60)).then(b => { if (b.length > 20) atr5.set(perp, { at: b.at(-1).t + 300000 >= want ? want : x.at, v: atrOf(b).at(-1) / b.at(-1).c * 100, next: Date.now() + 10000 }) }).catch(() => {})
  }
  return x.v
}

O.atr = p => F.atr(p)
// La Prova (conto finto) riusa zone, ATR, slittamento misurato e notifiche; non conosce nessuna funzione che invia ordini
Object.assign(PV, { context: O.context, atr: p => F.atr(p), slip: () => exitSlip(), notify: p => pushAll([{ ...p, url: `/liquidita?tab=prova${p.perp ? `&s=${p.perp}` : ''}` }]) })

// ---------- Giro ogni minuto ----------
export const runLiquidity = opt => asLiq('candele', () => cycle(opt))
async function cycle({ budgetMs = 45000 } = {}) {
  const t0 = Date.now(), lock = await getMeta(LOCK)
  if (lock && t0 - lock.at < 55000) return { skipped: 'giro precedente ancora in corso' }
  await setMeta(LOCK, { at: t0 })
  await cleanSlots()
  const out = { signals: 0, done: 0, errors: [] }
  try {
    try { out.guard = await asLiq('pos', guard) } catch (e) { out.errors.push(`posizioni: ${e.message}`) }
    // la candela appena chiusa arriva su Bitunix dopo un attimo
    const late = Date.now() % 60000
    if (late < 2500) await sleep(2500 - late)
    const [watch, s, states, blocked] = await Promise.all([getWatch(), getLiqSettings(), allStates(), apiBlocked().catch(() => ({}))])
    const due = Object.entries(watch).filter(([p, w]) => {
      const ms = TF_MS[w.tf], want = Math.floor(Date.now() / ms) * ms - ms, st = states[p]
      if (st?.eng?.tf === w.tf && st.eng.lastT >= want) return false
      // candela che non arriva (titolo senza scambi): tre tentativi, poi si aspetta la prossima
      return !(st && Date.now() - (want + ms) > 3 * 60000 && st.at > want + ms + 2 * 60000)
    }).sort(([a], [b]) => (states[a]?.at || 0) - (states[b]?.at || 0))
    const queue = [...due], news = [], infos = []
    const worker = async () => {
      while (queue.length && Date.now() - t0 < budgetMs) {
        const [perp, w] = queue.shift()
        try {
          const r = await refresh(perp, w, { minRR: s.minRR })
          out.done++; out.signals += r.fresh.length
          // automatico: prima degli avvisi, che non lo devono far aspettare
          for (const x of r.fresh) try { const a = await asLiq('pos', () => autoSignal(x, { shut: isShut(perp, x.at) && !w.closed })); if (a) (out.auto ||= []).push(`${short(perp)} ${a.result}${a.why ? `: ${a.why}` : ''}`) } catch (e) { out.errors.push(`automatico ${perp}: ${e.message}`) }
          const ok = t => Date.now() - (t + TF_MS[w.tf]) < LATE
          news.push(...r.fresh.filter(x => !x.nt.length))
          if (w.alerts && (w.closed || !isShut(perp))) for (const x of r.infos) if (ok(x.t) && ((x.type === 'range' && w.range) || (x.type === 'sweep' && w.sweep) || (x.type === 'annullato' && w.cancel))) infos.push(infoPayload(perp, x, w.tf))
        } catch (e) { out.errors.push(`${perp}: ${e.message}`); await getMeta(STATE + perp).then(x => setMeta(STATE + perp, { ...(x || {}), at: Date.now(), err: e.message })).catch(() => {}) } // stato riletto: quello di inizio giro può essere già superato
      }
    }
    await Promise.all([worker(), worker(), worker()])
    const sent = await pushAll(groupSignals(news, { minRR: s.minRR, blocked }))
    // nessun dispositivo iscritto o invio fallito su tutti: resta scritto nel segnale
    if (news.length && !sent?.sent) for (const g of news) { const x = await getMeta(SIG + g.id).catch(() => null); if (x) await setMeta(SIG + g.id, { ...x, nt: ['invio'] }).catch(() => {}) }
    await pushAll(groupInfos(infos))
    out.left = queue.length
    try { out.settled = await settleByPrice(watch) } catch (e) { out.errors.push(`esiti: ${e.message}`) }
    try { const a = await autoTick(); if (a.errors) out.errors.push(...a.errors) } catch (e) { out.errors.push(`automatico: ${e.message}`) }
    // Prova: come sarebbero finiti i trade chiusi a mano, ogni 5 minuti
    if (new Date().getUTCMinutes() % 5 === 2 && !(await usaBusy())) try { await paperGhosts() } catch (e) { out.errors.push(`prova: ${e.message}`) }
    // storico a 1 minuto con le due uscite: ogni 10 minuti, solo se Apertura USA è ferma
    if (new Date().getUTCMinutes() % 10 === 3 && Date.now() - t0 < 25000 && !(await usaBusy())) try { out.replay = await replaySignals() } catch (e) { out.errors.push(`storico: ${e.message}`) }
    // titoli non più seguiti con segnali ancora aperti: si completa solo l'esito, ogni quarto d'ora
    if (new Date().getUTCMinutes() % 15 === 1) for (const [perp, st] of Object.entries(states).filter(([p, x]) => !watch[p] && x.open?.length).slice(0, 5)) {
      if (Date.now() - t0 > budgetMs) break
      try { const tf = st.eng?.tf || '5m'; await setMeta(STATE + perp, { ...st, open: await outcomes(st.open, await closedBars(perp, tf, BARS), tf) }) } catch (e) { out.errors.push(`${perp}: ${e.message}`) }
    }
  } finally {
    out.ms = Date.now() - t0
    await setMeta('liq:last', { at: t0, ...out, errors: out.errors.slice(0, 5) }).catch(() => {})
    await setMeta(LOCK, { at: 0 })
  }
  return out
}
async function allStates() {
  const rows = await q(db().from('wt_meta').select('key, value').like('key', `${STATE}%`))
  return Object.fromEntries(rows.map(r => [r.key.slice(STATE.length), r.value]))
}

// ---------- Pagina ----------
export async function liqView() {
  const [auto, follow, watch, states, s, blocked, m, last] = await Promise.all([
    getAuto(), followState(), getWatch(), allStates(), getLiqSettings(), apiBlocked(), markets().catch(() => ({})), getMeta('liq:last'),
  ])
  const prices = Object.fromEntries(Object.entries(m).map(([k, x]) => [k, x.p]))
  const list = Object.entries(watch).map(([symbol, w]) => {
    const st = states[symbol], price = prices[symbol] ?? st?.price ?? null, move = st?.eng?.tf === LIQ_TF ? st.eng.last || null : null
    // l'ultima mossa è ancora valida? (segnale ancora aperto, o visto prima di sorvegliare e non ancora finito)
    if (move?.type === 'segnale') {
      const w0 = (st.warm || []).find(x => x.t === move.t && x.kind === move.kind)
      move.done = w0 ? !!settleSignal(w0, { price }).outcome : !(st.open || []).includes(`${move.t + TF_MS[LIQ_TF]}:${symbol}:${move.kind}`)
    }
    return { symbol, name: nameOf(symbol), group: groupOf(symbol), vol: m[symbol]?.vol ?? null, watch: w, price, act: (st?.open || []).length + (st?.warm || []).filter(x => !settleSignal(x, { price }).outcome).length, last: move, at: st?.at || null, err: st?.err || null, blocked: blocked[symbol] || null, usa: isUsa(symbol), shut: isShut(symbol) }
  })
  return { list, max: MAX_WATCH, auto, settings: s, trades: await tradesView(prices), last, follow: follow?.on ? { ok: follow.ok, fresh: Date.now() - follow.at < STALE } : null, allowed: ordersAllowed(), slow: openingNow(), at: Date.now() }
}
// Tutti i titoli di Bitunix, dal più scambiato: per la ricerca. [titolo, nome, gruppo, scambi di 24 ore, ordini via API]
export async function liqTitles() {
  const [pairs, blocked, m] = await Promise.all([getPairs(), apiBlocked(), markets().catch(() => ({}))])
  return { groups: GROUPS, starters: STARTERS, titles: pairs.filter(p => /^[A-Z0-9]+USDT$/.test(p.symbol)).map(p => [p.symbol, nameOf(p.symbol), groupOf(p.symbol), Math.round(m[p.symbol]?.vol || 0), blocked[p.symbol] ? 0 : 1]).sort((a, b) => b[3] - a[3]) }
}
async function known(perp) {
  if (!/^[A-Z0-9]{2,24}$/.test(perp || '') || !(await getPairs()).some(p => p.symbol === perp)) throw new LiqError('Titolo non trovato su Bitunix', 404)
  return perp
}
// Prezzo di adesso: lo legge la pagina solo mentre il flusso in tempo reale è interrotto (Bitunix non risponde ai browser)
export async function liqPrice(perp) {
  await known(perp)
  const x = await asLiq('candele', () => bookNow(perp))
  if (!x) throw new LiqError('Prezzo non disponibile su Bitunix', 502)
  return { price: x.p, a: x.a[0][0], b: x.b[0][0], at: Date.now() }
}
// Situazione aggiornata di un titolo senza salvare niente (grafico e calcolo di stop e target)
async function compute(perp, tf, w) {
  const row = w ? await getMeta(STATE + perp) : null, d = await load(perp, tf), s = await getLiqSettings()
  const r = advance(row?.eng?.tf === tf ? row.eng : null, d.bars, { ...d, stock: isStock(perp), manual: w?.manual || [], minRR: s.minRR, tf })
  return { ...r, bars: d.bars, row }
}
export async function liqChart(symbol, sigId = null) {
  // un segnale porta sempre al suo titolo
  const perp = await known(sigId ? String(sigId).split(':')[1] : symbol), tf = LIQ_TF, w = (await getWatch())[perp] || null
  const [c, saved, blocked, tick] = await Promise.all([compute(perp, tf, w), listSignals(60, perp), apiBlocked(), markets().then(m => Object.fromEntries(Object.entries(m).map(([k, x]) => [k, x.p]))).catch(() => ({}))])
  if (c.bars.length < 80) throw new LiqError('Bitunix ha ancora poche candele per questo titolo: serve qualche ora di scambi in più')
  let focus = sigId ? saved.find(x => x.id === sigId) || await getMeta(SIG + sigId) : null
  const live = await liveBar(perp, tf, c.bars.at(-1).t), price = tick[perp] ?? live?.c ?? c.bars.at(-1).c, warm0 = [...(c.row?.eng?.tf === tf ? c.row?.warm || [] : []), ...c.signals].filter(x => x.warm)
  // finito = stop o target toccati (candele chiuse, candela in corso o prezzo attuale) oppure scaduto; l'esito si salva subito
  const settle = async g => {
    const x = settleSignal(g, { bars: c.bars, live, price, tf: g.tf || tf })
    if (x.outcome && !g.outcome && g.id && c.bars[0].t <= Math.max(g.checkedT || 0, g.t)) await setMeta(SIG + g.id, x).catch(() => {})
    return x
  }
  const [signals, warm] = await Promise.all([saved, warm0].map(l => Promise.all(l.filter(x => x.t >= c.bars[0].t).map(settle))))
  const xs = await replayOf([...signals, ...(focus ? [focus] : [])].filter(x => x.outcome).map(x => x.id)).catch(() => ({}))
  for (const g of [...signals, ...(focus ? [focus] : [])]) { g.x = xs[g.id] || null; g.cb = cashbackR(g) }
  if (focus) focus = signals.find(x => x.id === focus.id) || (inScope(focus) ? await settle(focus) : null)
  return {
    symbol: perp, name: nameOf(perp), group: groupOf(perp), usa: isUsa(perp), shut: isShut(perp), vol: market.v[perp]?.vol ?? null, tf, watch: w, defaults: WATCH_DEFAULTS, price, bars: c.bars, live, atr: c.atr, zones: near(c.zones, price, 8), ranges: c.ranges, past: c.state.past,
    pend: c.state.pend.map(p => ({ type: p.type, side: p.zone.side, name: p.zone.names[0], x: p.x, t: p.first.t })), signals, warm, focus, blocked: blocked[perp] || null, at: Date.now(),
  }
}
export async function listSignals(limit, perp) {
  return (await q(db().from('wt_meta').select('value').like('key', `${SIG}%:${perp}:%`).order('key', { ascending: false }).limit(limit))).map(r => r.value).filter(inScope)
}
// Segnali di un titolo negli ultimi 7 giorni, in breve: la pagina conta quanti avviserebbero con ogni scelta
export async function notices(perp) {
  await known(perp)
  const from = Date.now() - 7 * 86400000
  return { days: 7, rows: (await listSignals(500, perp)).filter(g => g.at >= from).map(({ at, kind, grade, good }) => ({ at, kind, grade, good })) }
}
// Storico di tutti i titoli a 5 minuti in forma leggera per elenco e statistiche (fino a 5000 segnali, i più recenti)
const LIGHT = ['id', 'symbol', 'kind', 'side', 'grade', 'at', 'tf', 'rr', 'outcome', 'R', 'advice', 'good', 'truth', 'nt']
const FOLLOW = ['t', 'entry', 'stop', 'targets', 'checkedT'] // servono solo a capire se un segnale aperto è già finito
export async function signalHistory() {
  const out = [], cols = ['key', ...[...LIGHT, ...FOLLOW].map(k => `${k}:value->${k}`)].join(', ')
  for (let i = 0; i < 5; i++) {
    const page = c => db().from('wt_meta').select(c).like('key', `${SIG}%`).order('key', { ascending: false }).range(i * 1000, i * 1000 + 999)
    const r = await page(cols)
    // se la lettura dei soli campi non riesce si leggono le righe intere
    const rows = r.error ? (await q(page('key, value'))).map(x => Object.fromEntries([...LIGHT, ...FOLLOW].map(k => [k, x.value?.[k] ?? null]))) : r.data
    out.push(...rows)
    if (rows.length < 1000) break
  }
  const [prices, xs] = await Promise.all([out.some(x => !x.outcome) ? allTickers().catch(() => ({})) : {}, replayMap().catch(() => ({}))])
  return out.filter(inScope).map(x => {
    const y = x.outcome ? x : settleSignal(x, { price: prices[x.symbol] })
    return { ...Object.fromEntries(LIGHT.map(k => [k, y[k] ?? null])), x: xs[x.id] || null, cb: cashbackR(x) }
  })
}
// Segui un titolo, cambia i suoi avvisi o disegni, oppure smetti di seguirlo (watch: null)
export async function setWatch(perp, watch) {
  await known(perp)
  const all = await getWatch()
  if (watch === null) delete all[perp]
  else {
    if (!all[perp] && Object.keys(all).length >= MAX_WATCH) throw new LiqError(`Puoi seguire al massimo ${MAX_WATCH} titoli`)
    all[perp] = cleanWatch(watch || {}, all[perp])
  }
  await setMeta(WATCH, all)
  return { watch: all[perp] || null }
}
// Notifiche accese o spente su più titoli insieme, con un solo salvataggio: { TITOLO: true | false }. Non tocca filtri, disegni, sorveglianza né automatico
export async function setAlerts(x) {
  const on = Object.entries(x && typeof x === 'object' ? x : {}).filter(([, v]) => typeof v === 'boolean'), all = await getWatch()
  if (!on.length) throw new LiqError('Nessun titolo da cambiare')
  for (const [perp, alerts] of on) if (Object.hasOwn(all, perp)) all[perp] = { ...all[perp], alerts } // i titoli non seguiti non si aggiungono
  await setMeta(WATCH, all)
  return { alerts: Object.fromEntries(Object.entries(all).map(([k, w]) => [k, w.alerts])) }
}
// valori dell'uscita salvati, applicati anche alle posizioni aperte (Reale e Prova): solo se Lorenzo lo conferma in Regole
export async function applyExit() {
  const rule = exitOf(await getLiqSettings()), [live, paper] = await Promise.all([ruleTrades(rule), rulePaper(rule)])
  if (live.busy) throw new LiqError('Una posizione del Reale era occupata e tiene i valori di prima: riprova', 409)
  return { live: live.n, paper }
}
export async function saveLiqSettings(x) {
  const s = cleanLiqSettings({ ...(await getLiqSettings()), ...x })
  await setMeta('liq:settings', s)
  return s
}
