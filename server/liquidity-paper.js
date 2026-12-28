// «Prova» di Liquidità: conto finto da 2000 USDT, più posizioni insieme (una per titolo). Calcoli in shared/paper.js, regole in docs/liquidita.md.
// NON PUÒ INVIARE ORDINI: da bitunix.js si importano solo dati pubblici (nessuna funzione firmata) e questo file non importa mai
// liquidity-orders.js, liquidity-follow.js, live.js o gli exchange. Lo controlla tests/liquidity-paper.test.mjs: non togliere quella prova.
// Tutto in wt_meta, separato dal Reale:
//  liq:pv:acc  { v, run, start, at, ps, net, fees, cash, fund, n, outs, old }: conto e posizioni aperte (ps) in una riga sola. Ogni scrittura vale
//              solo se `v` è ancora quello letto, quindi due modifiche insieme (pagina e controllo) non si sovrascrivono e non si apre due volte;
//              il margine usato si toglie dal saldo libero. Fino al 28/12/2026 c'era una posizione sola (pos, out): si legge ancora;
//  liq:pv:tr:<prova>:<id>  trade chiusi (anche delle prove archiviate) · liq:pv:follow  controllo ogni secondo attivo.
import { klines, bookNow, positionTiers, fundingHistory } from './bitunix.js'
import { pricesNow } from './liquidity-prices.js'
import { minutes } from './minutes.js'
import { getPairs } from './pairs.js'
import { db, q, getMeta, setMeta } from './db.js'
import { asLiq } from './rate.js'
import { heartbeat, mine } from './liquidity-beat.js'
import { createStream } from '../shared/stream.js'
import { cleanLiqSettings, exitOf, planFor, settleSignal, atrPctBy5, LIQ_PERP, SLIP } from '../shared/liquidity.js'
import { shortOf } from '../shared/titles.js'
import { paperQuote, paperOpen, paperStep, paperTick, paperCheck, paperRise, minsOf, paperClose, paperMove, paperAuto, paperPhase, netAt, roundP, PAPER_START, GAP_MS, GHOST_MS, HOW_NAME } from '../shared/paper.js'

const ACC = 'liq:pv:acc', TR = 'liq:pv:tr:', KEY = 'liq:pv:follow', M1 = 60000, WARM = 80 * M1
export const HANDOVER = 600000, MAX_MS = 720000, STALE = 8000
// sostituibili nelle prove; context, atr, slip e notify arrivano da server/liquidity.js
export const P = {
  now: () => Date.now(), sleep: ms => new Promise(r => setTimeout(r, ms)), id: () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  // prezzo di adesso, dal book: mai dalle candele a richiesta (Bitunix dà solo minuti già chiusi) né dal ticker (in ritardo di 1–3 secondi)
  book: async perp => { const b = await asLiq('pos', () => bookNow(perp)); if (!b) throw new PaperError('Prezzo non disponibile su Bitunix', 502); return b },
  prices: perps => pricesNow(perps), // per il controllo ogni secondo, quando il flusso è caduto
  stream: symbols => createStream({ symbols, now: () => P.now(), book: true }),
  klines, minutes, tiers: positionTiers, funding: fundingHistory, pairs: getPairs, context: null, atr: async () => null, slip: async () => SLIP, notify: async () => {},
}
export class PaperError extends Error { constructor(msg, status = 400) { super(msg); this.status = status } }

// ---------- Conto ----------
const fresh = (now, old = []) => ({ v: '1', run: String(now), start: PAPER_START, at: now, ps: [], net: 0, fees: 0, cash: 0, fund: 0, n: 0, outs: [], old })
// righe di prima, con una posizione sola su BTC
function shape(a) {
  if (!a || a.ps) return a
  const { pos, out, ...x } = a
  return { ...x, ps: pos ? [{ ...pos, perp: pos.perp || LIQ_PERP }] : [], outs: out ? [out] : [] }
}
async function read() {
  const a = await getMeta(ACC)
  if (a) return shape(structuredClone(a))
  await db().from('wt_meta').insert({ key: ACC, value: fresh(P.now()) }) // se l'ha appena creato un altro, vale quello
  return shape(structuredClone(await getMeta(ACC)))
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
  a.ps = a.ps.filter(t => t.id !== c.id); a.n++; a.net += c.pnl; a.fees += c.fees; a.cash += c.cash; a.fund += c.fund
  a.outs.push({ ...c, run: a.run, ...(ghost ? { gh: 'open', ghost } : {}) })
}
async function flush(a) {
  if (!a.outs.length) return a
  const done = a.outs.map(o => o.id)
  for (const o of a.outs) {
    const { error } = await db().from('wt_meta').insert({ key: `${TR}${o.run}:${o.id}`, value: o })
    if (error && !/duplicate/i.test(error.message)) throw new Error(`Database: ${error.message}`)
  }
  return (await change(x => { x.outs = x.outs.filter(o => !done.includes(o.id)) })).a
}

// ---------- Prezzi ----------
const settings = async () => cleanLiqSettings((await getMeta('liq:settings')) || {})
const fund = new Map() // per titolo
export const __reset = () => fund.clear() // solo per le prove
// funding: si rilegge solo quando ne scade uno (orario e prezzo veri di Bitunix)
async function fundingNow(perp, now) {
  const f = fund.get(perp) || { list: [], next: 0, tryAt: 0 }
  if (now < f.next + 3000 || now < f.tryAt) return f.list
  fund.set(perp, { ...f, tryAt: now + 10000 })
  try { const l = await P.funding(perp); if (l.length) fund.set(perp, { list: l, next: l.at(-1).t + (l.length > 1 ? l.at(-1).t - l.at(-2).t : 8 * 36e5), tryAt: now + 10000 }) } catch { /* si riprova */ }
  return fund.get(perp).list
}
// Controllo rimasto fermo: candele da 1 minuto chiuse da dove si era rimasti (con quelle prima, per l'ATR). Un buco non si salta in silenzio: si riprova
async function recover(pos, funding, now) {
  const from = minsOf(pos)[0].t, cur = Math.floor(now / M1) * M1
  if (cur <= from) { pos.gaps++; pos.at = now; return null } // ancora nello stesso minuto: ci pensa paperCheck quando si chiude
  const all = (await P.minutes(pos.perp, from - WARM, cur)).filter(b => b.t < cur), by5 = atrPctBy5(all), live = await P.atr(pos.perp).catch(() => null)
  if (all.filter(b => b.t >= from).length < (cur - from) / M1) throw new Error('candele da 1 minuto incomplete')
  return paperStep(pos, all, { atr: t => by5(t) ?? live, funding, now })
}
// un passo con i prezzi dati; bars = candele chiuse da confrontare, se sono arrivate; book = per il prezzo vero d'uscita. Restituisce il trade chiuso, o null
async function step(pos, { ticks, bars = null, now, book = null, funding = null }) {
  const list = funding || await fundingNow(pos.perp, now), v = await P.atr(pos.perp).catch(() => null)
  if (now - pos.at > GAP_MS) { const c = await recover(pos, list, now); if (c) return c }
  const x = bars ? paperCheck(pos, bars, now) : { closed: null, ticks: [] }
  // l'ultimo prezzo chiude sempre la lista: uno stop alzato da una candela si confronta con il prezzo di adesso
  return x.closed || paperTick(pos, [...x.ticks, ...ticks], { atr: () => v, funding: list, now, book })
}
const noise = (a, b) => `${a.stop}|${a.auto.on}|${a.mins?.length}|${a.fundT}|${!!a.beAt}` === `${b.stop}|${b.auto.on}|${b.mins?.length}|${b.fundT}|${!!b.beAt}`

// ---------- Notifiche ----------
const sideName = s => (s > 0 ? 'LONG' : 'SHORT'), s2 = v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`
const pxs = (t, p) => p.toFixed(Math.min(6, t.dec ?? 1))
const closedNote = c => ({ title: `PROVA · ${shortOf(c.perp)} chiuso: ${HOW_NAME[c.how].toLowerCase()}`, body: `${sideName(c.side)} chiuso a ${pxs(c, c.exit)} · ${s2(c.pnl)} USDT finti${c.R === null ? '' : ` (${s2(c.R)}R)`}.`, tag: `pvend-${c.id}`, perp: c.perp })
const beNote = t => ({ title: `PROVA · ${shortOf(t.perp)}: pareggio protetto`, body: `${sideName(t.side)}: lo stop è a ${t.stop}. Costi compresi non dovresti più perdere. Conto finto.`, tag: `pvbe-${t.id}`, perp: t.perp })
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
async function market(perp, sigId) {
  if (!/^[A-Z0-9]{2,24}$/.test(perp || '')) throw new PaperError('Titolo non valido')
  const pair = (await P.pairs()).find(p => p.symbol === perp)
  if (!pair) throw new PaperError(`${shortOf(perp)} non risulta tra le coppie di Bitunix`, 404)
  const [s, tiers, slip, ctx, sig0] = await Promise.all([settings(), P.tiers(perp).catch(() => null), P.slip(), P.context(perp), sigId ? getMeta(`liq:sig:${sigId}`) : null])
  if (!ctx?.atr) throw new PaperError('Candele non disponibili adesso: riprova', 502)
  // il book si legge per ultimo: è il prezzo d'entrata
  const { p: price, a, b } = await P.book(perp), sig = sig0?.symbol === perp ? settleSignal(sig0, { bars: ctx.bars, price, now: P.now() }) : null, dec = pair.quotePrecision ?? 1
  return { s, sig, price, dec, m: { perp, price, book: { a, b }, riskPct: s.riskPct, tiers, maxLev: pair.maxLeverage || null, basePrecision: pair.basePrecision, minQty: pair.minQty || 0, slip }, stops: { 1: stopFor({ side: 1, price, sig, ctx, dec }), [-1]: stopFor({ side: -1, price, sig, ctx, dec }) } }
}
const balanceOf = a => a.start + a.net
const usedOf = a => a.ps.reduce((x, t) => x + t.margin, 0)
// saldo libero: tolti il margine e la commissione d'entrata delle posizioni aperte
const freeOf = a => balanceOf(a) - a.ps.reduce((x, t) => x + t.margin + t.feeIn, 0)
const full = (a, perp, max) => (a.ps.some(t => t.perp === perp) ? `Hai già una posizione su ${shortOf(perp)} nella Prova: una per titolo` : a.ps.length >= max ? `Hai già ${a.ps.length} posizioni nella Prova: il massimo è ${max} (lo cambi in Regole)` : null)
export async function paperPlan(perp, sigId = null) {
  const [a, k] = await Promise.all([read(), market(perp, sigId)])
  return { ...k.m, balance: balanceOf(a), free: freeOf(a), stops: k.stops, lev: k.s.leverage, sigEnd: k.sig?.outcome || null, busy: full(a, perp, k.s.pvMax), at: P.now() }
}
export async function openPaper({ symbol, side, leverage, margin, sigId = null, seen = null }) {
  if (side !== 1 && side !== -1) throw new PaperError('Scegli long o short')
  await flush(await read())
  const k = await market(symbol, sigId), st = k.stops[side]
  // si entra con lo stop mostrato; se nel frattempo è cambiato parecchio si fa rivedere, mai un numero non visto
  if (seen > 0) { if (side * (k.price - seen) <= 0 || Math.abs(seen - st.stop) > Math.abs(k.price - st.stop) * 0.25) return { changed: true, stop: st.stop }; st.stop = roundP(seen, k.dec) }
  const { r } = await change(a => {
    const no = full(a, symbol, k.s.pvMax)
    if (no) throw new PaperError(no)
    const now = P.now(), quote = paperQuote({ side, lev: +leverage || k.s.leverage, margin: +margin > 0 ? +margin : null }, { ...k.m, stop: st.stop, balance: balanceOf(a), free: freeOf(a) })
    if (quote.blocks.length) throw new PaperError(quote.blocks.join(' · '))
    const sg = k.sig && k.sig.side === side ? k.sig : null
    let id = now
    while (a.ps.some(t => t.id === String(id))) id++ // due titoli aperti nello stesso istante
    const t = paperOpen(quote, { id: String(id), perp: symbol, now, rule: exitOf(k.s), dec: k.dec, src: sg ? 'segnale' : 'idea', sig: sg && { id: sg.id, kind: sg.kind, grade: sg.grade, target: sg.targets?.[0]?.p ?? null }, why: st.why })
    a.ps.push(t)
    return t
  })
  return { pos: r }
}
// Ogni modifica parte dalla situazione di adesso: prima si guarda se lo stop è già scattato
async function act(id, fn) {
  const gone = () => new PaperError('La posizione non è più aperta', 409), a0 = await read(), t0 = a0.ps.find(t => t.id === String(id))
  if (!t0) throw gone()
  const [book, atr] = await Promise.all([P.book(t0.perp), P.atr(t0.perp).catch(() => null)]), now = P.now(), x = { price: book.p, book, now, atr }
  let ended = null, pos = null
  const { a } = await change(async a => {
    ended = null; pos = a.ps.find(t => t.id === String(id))
    if (!pos) throw gone()
    const c = await step(pos, { ticks: [{ p: book.p, t: now, r: now }], now: Math.max(now, pos.at), book })
    if (c) { ended = c; settle(a, c); return }
    ended = fn(a, x, pos)
  })
  if (ended) await after(a, ended)
  return { pos: ended ? null : pos, closed: ended }
}
export const movePaper = (id, p) => act(id, (a, x, t) => { const no = paperMove(t, +p, x.price, x.now); if (no) throw new PaperError(no); return null })
// la pagina ha visto il prezzo toccare lo stop: si verifica adesso, con il prezzo letto dal server. Chiude solo se è vero, una volta sola
export const checkPaper = id => act(id, () => null)
export const autoPaper = id => act(id, (a, x, t) => { paperAuto(t, x.price, x.atr, x.now); return null })
export const closePaper = id => act(id, (a, x, t) => {
  const c = paperClose(t, x.price, 'me', x.now, { book: x.book })
  settle(a, c, { pos: t }) // si continua a seguire per dire come sarebbe finita
  return c
})
// valori dell'uscita cambiati in Regole, applicati anche alle posizioni aperte: lo stop si ricalcola al prossimo giro e non torna indietro
export async function rulePaper(rule) {
  if (!(await read()).ps.length) return false
  return (await change(a => { for (const t of a.ps) t.rule = rule; return a.ps.length > 0 })).r
}
export async function resetPaper(confirm) {
  if (confirm !== true) throw new PaperError('Serve la conferma')
  await flush(await read())
  return (await change(a => {
    if (a.ps.length) throw new PaperError('Chiudi prima le posizioni aperte')
    const now = P.now(), was = { run: a.run, from: a.at, to: now, start: a.start, net: a.net, cash: a.cash, n: a.n }
    Object.assign(a, fresh(now, [...(a.old || []), ...(a.n ? [was] : [])].slice(-50)), { v: a.v })
  })).a
}

// ---------- Pagina ----------
export async function paperView() {
  const [a0, l, set] = await Promise.all([read(), getMeta(KEY), settings()]), a = a0.outs.length ? await flush(a0).catch(() => a0) : a0
  const { outs, v, ps, ...acc } = a, alive = !!l?.on && P.now() - l.at < STALE
  const list = await Promise.all(ps.map(async t => ({ ...t, phase: paperPhase(t), atStop: netAt(t, t.stop), rise: paperRise(t, await P.atr(t.perp).catch(() => null)), now: alive ? l.px?.[t.perp] || null : null })))
  return { ...acc, balance: balanceOf(a), used: usedOf(a), free: freeOf(a), max: set.pvMax, list, via: l?.via || null, fresh: !ps.length || alive || ps.every(t => P.now() - t.openedAt < STALE), at: P.now() }
}
export async function paperTrades(run = null) {
  const a = await read(), id = /^\d+$/.test(run || '') ? run : a.run, out = []
  for (let i = 0; i < 5; i++) {
    const rows = await q(db().from('wt_meta').select('value').like('key', `${TR}${id}:%`).order('key', { ascending: false }).range(i * 1000, i * 1000 + 999))
    out.push(...rows.map(r => r.value))
    if (rows.length < 1000) break
  }
  for (const o of a.outs) if (o.run === id && !out.some(t => t.id === o.id)) out.unshift(o)
  // della posizione seguita «senza di me» alla pagina serve solo l'esito
  return { run: id, start: id === a.run ? a.start : a.old.find(o => o.run === id)?.start ?? PAPER_START, trades: out.map(({ ghost, ...t }) => ({ ...t, perp: t.perp || LIQ_PERP, ...(ghost ? { ghost: { end: ghost.end || null } } : {}) })) }
}

// ---------- Controllo ogni secondo, anche ad app chiusa ----------
// Stesso meccanismo del Reale, ma con il suo turno (liq:pv:follow = { id, start, at, on, via, px }; px = ultimi prezzi per titolo { p, a, b }).
// Un solo flusso di Bitunix per tutte le posizioni (shared/stream.js), con il book: a ogni giro si guardano tutte e si scrive una volta sola.
// I titoli che il flusso non copre si leggono a richieste con la priorità delle posizioni, senza far aspettare gli altri.
export const runPaper = opt => asLiq('pos', () => loop(opt))
const soon = (p, ms) => { let id; return Promise.race([p, new Promise((_, no) => { id = setTimeout(() => no(new Error('prezzo in ritardo')), ms) })]).finally(() => clearTimeout(id)) }
const best = (p, b) => ({ p, ...(b?.a ? { a: b.a[0][0], b: b.b[0][0] } : {}) })
async function loop({ maxMs = MAX_MS, wait = false } = {}) {
  let a = shape(await getMeta(ACC))
  if (!a?.ps.length) { if (a?.outs.length) await flush(structuredClone(a)); return { skipped: 'nessuna posizione' } }
  const alive = p => p?.on && P.now() - p.at < STALE && P.now() - p.start < HANDOVER
  let prev = await getMeta(KEY)
  for (let i = 0; wait && alive(prev) && i < 6; i++) { await P.sleep(1000); prev = await getMeta(KEY) }
  if (alive(prev)) return { skipped: 'controllo già attivo' }
  const id = P.id(), start = P.now(), out = { id, loops: 0, errors: 0, end: null, via: {}, most: 0 }, bg = []
  let state = { start, on: a.ps.length, via: null, px: {} }, mem = null, savedAt = 0, beat = 0, poke = null, asked = false
  const left = new Map(), bars = new Map(), asking = new Set(), askAt = new Map(), rise = new Map(), rest = new Map() // tutti per titolo, rise per posizione
  await setMeta(KEY, { id, ...state, at: start })
  const feed = P.stream([...new Set(a.ps.map(t => t.perp))]), beating = heartbeat({ key: KEY, id, now: P.now, value: () => state })
  const back = (perp, l) => left.set(perp, [...l, ...(left.get(perp) || [])])
  const ask = names => soon(P.prices(names), 5000).then(l => { const t = P.now(); for (const [s, x] of Object.entries(l)) rest.set(s, { ...x, at: t }) })
  try {
    for (;;) {
      const t0 = P.now(), taken = new Map()
      let redo = false // la pagina ha scritto nello stesso momento: si riprova subito, con gli stessi prezzi
      beating.turn()
      try {
        feed?.poll()
        const [l, acc] = await Promise.all([getMeta(KEY), read()])
        a = acc
        if (l && l.id !== id) { out.end = 'sostituito'; break }
        if (t0 - start > maxMs) { out.end = 'tempo finito'; break }
        if (!a.ps.length) { state = { ...state, on: 0 }; await mine(KEY, id, { ...state, at: t0 }); out.end = 'nessuna posizione'; break }
        // tra un salvataggio e l'altro la situazione più fresca è in memoria; se la pagina ha cambiato qualcosa vale il database
        if (mem?.v === a.v) a.ps = structuredClone(mem.ps)
        const names = [...new Set(a.ps.map(t => t.perp))]
        feed?.want(names)
        out.most = Math.max(out.most, names.length)
        const now0 = P.now(), slow = names.filter(s => !feed?.alive(s)), via = slow.length ? 'richieste' : 'flusso'
        out.via[via] = (out.via[via] || 0) + 1
        // tutti senza flusso: si aspetta il prezzo. Solo qualcuno: si chiede in sottofondo e gli altri vanno avanti
        if (slow.length === names.length) await ask(slow)
        else if (slow.length && !asked) { asked = true; bg.push(ask(slow).catch(() => {}).finally(() => { asked = false; poke?.() })) }
        const now = slow.length === names.length ? P.now() : now0, px = {}
        for (const s of names) {
          const list = [...(left.get(s) || []), ...(feed?.take(s) || [])], x = rest.get(s)
          left.delete(s); rest.delete(s)
          if (x) list.push({ p: x.p, t: x.at, r: x.at })
          const book = feed?.book(s) || (x?.a ? x : null), p = list.at(-1)?.p ?? feed?.last(s)
          taken.set(s, { list, book })
          px[s] = p > 0 ? best(p, book) : state.px[s]
        }
        state = { ...state, on: a.ps.length, via, px }
        if (t0 - beat >= 2500) { beat = t0; bg.push(mine(KEY, id, { ...state, at: t0 }).catch(() => {})) }
        const was = structuredClone(a.ps), closed = [], notes = [], failed = new Set()
        await Promise.all(a.ps.map(async (t, i) => {
          const { list, book } = taken.get(t.perp), got = bars.get(t.perp) || null, use = list.filter(k => k.r >= t.at) // i prezzi di prima di una modifica fatta dalla pagina non contano
          bars.delete(t.perp)
          // stop alzato da una candela, senza scambi nuovi: si confronta comunque con l'ultimo prezzo
          if (got && !use.length && feed?.last(t.perp)) use.push({ p: feed.last(t.perp), t: now, r: now })
          try {
            const c = await step(t, { ticks: use, bars: got, now, book })
            if (c) { closed.push(c); return }
            rise.set(t.id, paperRise(t, await P.atr(t.perp).catch(() => null)))
            if (wantsNote(t)) { t.noted = true; notes.push(beNote(t)) }
          } catch (e) { out.errors++; out.err = `${shortOf(t.perp)}: ${e.message}`; a.ps[i] = was[i]; failed.add(t.perp) } // le altre posizioni vanno avanti
        }))
        out.loops++
        for (const c of closed) settle(a, c)
        if (closed.length || notes.length || t0 - savedAt >= 3000 || a.ps.some(t => !noise(was.find(x => x.id === t.id), t))) {
          if (await write(a)) {
            savedAt = t0; mem = { v: a.v, ps: a.ps }
            for (const s of failed) back(s, taken.get(s).list)
            if (closed.length) { mem = null; await flush(a).catch(() => {}); for (const c of closed) bg.push(P.notify(closedNote(c)).catch(() => {})) }
            for (const n of notes) bg.push(P.notify(n).catch(() => {}))
          } else { mem = null; redo = true; for (const [s, x] of taken) back(s, x.list) }
        } else { mem = { v: a.v, ps: a.ps }; for (const s of failed) back(s, taken.get(s).list) }
        // minuto chiuso: si chiede la sua candela senza fermare il controllo
        const cur = Math.floor(now / M1) * M1
        if (now - cur > 1500) for (const t of a.ps) if (minsOf(t)[0].t < cur && !asking.has(t.perp) && now >= (askAt.get(t.perp) || 0)) {
          const s = t.perp
          asking.add(s); askAt.set(s, now + 4000)
          P.klines(s, '1m', 15).then(b => { bars.set(s, b) }, () => {}).finally(() => { asking.delete(s) })
        }
        if (closed.length || redo) continue
      } catch (e) { out.errors++; out.err = e.message; mem = null; for (const [s, x] of taken) back(s, x.list) }
      // un prezzo che fa muovere o scattare uno degli stop risveglia subito il controllo
      const ps = a?.ps || [], pause = Math.max(50, 1000 - (P.now() - t0)), hot = (s, x) => ps.some(t => t.perp === s && (t.side * (x - t.stop) <= 0 || (rise.get(t.id) > 0 && t.side * (x - rise.get(t.id)) >= 0)))
      await Promise.race([P.sleep(pause), new Promise(ok => { poke = ok }), ...(feed ? [feed.until(hot)] : [])])
    }
  } finally { beating.stop(); feed?.close(); await Promise.allSettled(bg.slice(-20)) }
  return out
}
// Trade chiusi da me: come sarebbe finita lasciando fare allo stop (candele da 1 minuto, al peggio). Dal giro di Liquidità
export async function paperGhosts(limit = 4) {
  const rows = await q(db().from('wt_meta').select('key, value').like('key', `${TR}%`).eq('value->>gh', 'open').limit(limit)), out = { n: rows.length, done: 0 }
  for (const { key, value } of rows) {
    const t = structuredClone(value), g = t.ghost.pos, now = P.now(), to = Math.min(now, t.closedAt + GHOST_MS)
    g.perp ||= LIQ_PERP
    const all = await P.minutes(g.perp, minsOf(g)[0].t - WARM, to), bars = all.filter(b => b.t >= minsOf(g)[0].t && b.t + M1 <= to)
    if (!bars.length) continue
    const by5 = atrPctBy5(all), end = paperStep(g, bars, { atr: by5, funding: await fundingNow(g.perp, now), now: bars.at(-1).t + M1 }) || (now - t.closedAt >= GHOST_MS ? paperClose(g, bars.at(-1).c, 'scaduto', to) : null)
    if (end) { t.gh = 'done'; t.ghost = { end: { how: end.how, exit: end.exit, pnl: end.pnl, R: end.R, at: end.closedAt, amb: end.amb } }; out.done++ }
    await setMeta(key, t)
  }
  return out
}
