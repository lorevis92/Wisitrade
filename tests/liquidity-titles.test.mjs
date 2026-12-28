// Prove della Prova con più titoli insieme: saldo comune, margine che si scala, una per titolo, massimo, prezzo vero del book, stop in tempo reale
// su cinque posizioni, titoli aggiunti senza perdere gli altri, un titolo muto che non ferma gli altri, richieste a Bitunix sotto controllo.
// Prezzi, flusso, database e orologio finti: nessun ordine vero. node tests/liquidity-titles.test.mjs
import assert from 'node:assert/strict'
import { fakeDb } from './fakes.mjs'
import { __setDb, setMeta } from '../server/db.js'
import { createStream } from '../shared/stream.js'
import { B } from '../server/liquidity-beat.js'
import { P, runPaper, openPaper, closePaper, movePaper, checkPaper, rulePaper, resetPaper, paperView, paperTrades, __reset } from '../server/liquidity-paper.js'
import { pricesNow } from '../server/liquidity-prices.js'
import { R } from '../server/rate.js'
import { walk, paperQuote, upnlAt, netAt, byTitle, byGroup } from '../shared/paper.js'
import { exitOf, cleanLiqSettings } from '../shared/liquidity.js'

const perf = performance.now.bind(performance); let skew = 0; performance.now = () => perf() + (skew += 300)
const results = [], test = async (n, fn) => { try { await fn(); results.push(['OK', n]) } catch (e) { results.push(['ERRORE', `${n} · ${e.stack.split('\n').slice(0, 6).join(' ')}`]) } }
const T0 = 1_800_000_000_000, M1 = 60000, BASE = { BTCUSDT: 50000, ETHUSDT: 3000, SOLUSDT: 150, XAUUSDT: 4200, NVDAUSDT: 190, INTCUSDT: 40 }, ALL = Object.keys(BASE), FIVE = ALL.slice(0, 5)
let clock, db, notes, socks, events, price, half, size, gen, beats, reads, muted, subs, onTime, noSocket
class Sock {
  constructor() { if (noSocket) throw new Error('rete'); this.readyState = 0; this.on = new Set(); socks.push(this); queueMicrotask(() => { if (!this.readyState) { this.readyState = 1; this.onopen?.() } }) }
  send(x) { const m = JSON.parse(x); if (m.op === 'ping') return; subs.push(m); for (const a of m.args) m.op === 'subscribe' ? this.on.add(a.symbol) : this.on.delete(a.symbol) }
  close() { this.readyState = 3 }
}
const cast = (symbol, ch, data) => { if (!muted.has(symbol)) for (const s of socks) if (s.readyState === 1 && s.on.has(symbol)) s.onmessage?.({ data: JSON.stringify({ ch, symbol, ts: clock, data }) }) }
const bookOf = s => ({ a: [[price[s] * (1 + half[s] / 100), size[s]]], b: [[price[s] * (1 - half[s] / 100), size[s]]] })
const sendBook = s => { const k = bookOf(s), t = l => l.map(x => x.map(String)); cast(s, 'depth_book15', { a: t(k.a), b: t(k.b) }) }
const trade = (s, p) => { price[s] = p; sendBook(s); cast(s, 'trade', [{ p: String(p), v: '1', s: 'buy' }]) }
const micro = async (n = 40) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)) }
async function sleep(ms) {
  const me = ++gen, end = clock + ms
  while (clock < end && me === gen) {
    const next = events[0] && T0 + events[0][0] * 1000 <= end ? events.shift() : null, to = next ? Math.max(clock, T0 + next[0] * 1000) : end, was = clock
    clock = to
    for (let b = Math.floor(was / 1000) + 1; b * 1000 <= to; b++) { for (const s of ALL) { cast(s, 'ticker', { la: String(price[s]) }); sendBook(s) } for (const f of beats) await f() }
    if (next) typeof next[1] === 'function' ? await next[1]() : trade(next[1], next[2])
    await onTime?.(); await micro(6)
  }
}
function setup(ev = [], o = {}) {
  clock = T0; price = { ...BASE }; half = Object.fromEntries(ALL.map(s => [s, 0.005])); size = Object.fromEntries(ALL.map(s => [s, 1e6])); events = ev; gen = 0; socks = []; subs = []; notes = []; beats = new Set(); reads = []; muted = new Set(); onTime = null; noSocket = false; __reset()
  db = fakeDb({ wt_meta: [{ key: 'pairs', value: { at: Date.now(), list: ALL.map(symbol => ({ symbol, maxLeverage: 100, basePrecision: 4, minQty: 0.0001, quotePrecision: symbol === 'BTCUSDT' ? 1 : 2, api: true })) } }], wt_accounts: [], wt_positions: [], wt_subs: [] }); __setDb(db.client)
  globalThis.fetch = async (u, i) => {
    assert.equal(i?.method || 'GET', 'GET'); const x = new URL(u), s = x.searchParams.get('symbol'), ok = data => new Response(JSON.stringify({ code: 0, data })); reads.push([clock, x.pathname.split('/').pop(), s])
    if (x.pathname.endsWith('/market/depth')) { const k = bookOf(s); return ok({ asks: k.a, bids: k.b }) }
    if (x.pathname.endsWith('/market/tickers')) return ok(ALL.map(symbol => ({ symbol, lastPrice: String(price[symbol]), last: String(price[symbol]), quoteVol: '1' })))
    if (x.pathname.endsWith('/market/kline')) { const cur = Math.floor(clock / M1) * M1; return ok(Array.from({ length: 15 }, (_, k) => ({ time: cur - (k + 1) * M1, open: BASE[s], high: BASE[s], low: BASE[s], close: BASE[s], baseVol: 1 }))) }
    if (x.pathname.endsWith('/get_position_tiers')) return ok([{ startValue: 0, endValue: 1e6, leverage: 100, maintenanceMarginRate: 0.003 }])
    return ok([])
  }
  Object.assign(P, { stream: symbols => createStream({ Socket: Sock, symbols, now: () => clock, book: true }), prices: pricesNow, now: () => clock, sleep, notify: async p => { notes.push(p) }, atr: async () => 0.2, slip: async () => 0.01, context: async s => ({ zones: [], atr: BASE[s] * 0.002, bars: [] }) }, o)
  Object.assign(R, { now: () => clock, sleep: async () => {}, busy: async () => false, take: async () => true, clean: async () => {} })
  B.every = fn => { beats.add(fn); return () => beats.delete(fn) }
}
const acc = () => db.tables.wt_meta.find(r => r.key === 'liq:pv:acc').value, on = s => acc().ps.find(t => t.perp === s)
const closed = () => db.tables.wt_meta.filter(r => r.key.startsWith('liq:pv:tr:')).map(r => r.value)
const go = maxMs => { const l = db.tables.wt_meta.find(r => r.key === 'liq:pv:follow'); if (l) l.value = { ...l.value, on: 0 }; return runPaper({ maxMs }) }
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`)
const open = (symbol, side = 1, o = {}) => openPaper({ symbol, side, leverage: 10, margin: 150, ...o }).then(r => r.pos)
const openAll = async (side = 1, o) => { for (const s of FIVE) await open(s, side, o) }

await test('saldo comune: il margine usato e la commissione si tolgono dal libero, e tornano alla chiusura', async () => {
  setup(); await openAll(); const v = await paperView(); assert.equal(v.list.length, 5); near(v.balance, 2000); near(v.used, v.list.reduce((a, t) => a + t.margin, 0)); near(v.free, 2000 - v.list.reduce((a, t) => a + t.margin + t.feeIn, 0))
  const t = v.list[1]; const r = await closePaper(t.id); const w = await paperView(); assert.equal(w.list.length, 4); near(w.balance, 2000 + r.closed.pnl); near(w.free - v.free, t.margin + t.feeIn + r.closed.pnl)
  setup(); await open('BTCUSDT', 1, { margin: 1500 }); await assert.rejects(open('ETHUSDT', 1, { margin: 600 }), /saldo libero/); const p = await open('ETHUSDT', 1, { margin: null, leverage: 2 }); assert.ok(p.margin < 500)
})
await test('una per titolo e massimo scelto in Regole, anche con aperture nello stesso istante', async () => {
  setup(); await openAll(); await assert.rejects(open('INTCUSDT'), /massimo è 5/); await assert.rejects(open('BTCUSDT', -1), /una per titolo/)
  await setMeta('liq:settings', cleanLiqSettings({ pvMax: 6 })); await open('INTCUSDT'); assert.equal(acc().ps.length, 6)
  setup(); await setMeta('liq:settings', cleanLiqSettings({ pvMax: 3 })); const r = await Promise.allSettled([...FIVE, 'BTCUSDT', 'ETHUSDT'].map(s => open(s))); assert.equal(r.filter(x => x.status === 'fulfilled').length, 3); assert.equal(new Set(acc().ps.map(t => t.perp)).size, 3); assert.equal(new Set(acc().ps.map(t => t.id)).size, 3)
  assert.equal(cleanLiqSettings({}).pvMax, 5); assert.throws(() => { if (cleanLiqSettings({ pvMax: 99 }).pvMax > 10) return; throw new Error('ok') })
})
await test('book: chi compra paga la vendita, chi vende incassa l\'acquisto; un ordine grande consuma più livelli', () => {
  const l = [[100, 2], [101, 3], [103, 5]]; near(walk(l, 1).px, 100); near(walk(l, 4).px, (200 + 202) / 4); assert.ok(walk(l, 10).full); assert.equal(walk(l, 11).full, false)
  const m = { price: 100, stop: 99, balance: 1e5, free: 1e5, riskPct: 0.4, tiers: null, maxLev: 100, basePrecision: 3, minQty: 0.001, slip: 0.01 }, thin = { a: [[100.1, 5], [100.4, 50]], b: [[99.9, 5], [99.6, 50]] }, deep = { a: [[100.001, 1e5]], b: [[99.999, 1e5]] }
  const a = paperQuote({ side: 1, lev: 10, margin: 200 }, { ...m, book: thin }), b = paperQuote({ side: 1, lev: 10, margin: 200 }, { ...m, book: deep }); assert.ok(a.entry > 100.1 && a.entry < 100.4); near(b.entry, 100.001); assert.ok(a.loss > b.loss * 1.2); assert.ok(a.be > b.be); near(b.slip, 0.01); assert.ok(a.slip > 0.1)
  assert.match(paperQuote({ side: 1, lev: 10, margin: 1000 }, { ...m, book: thin }).blocks.join(), /Troppo grande/); const s = paperQuote({ side: -1, lev: 10, margin: 200 }, { ...m, stop: 101, book: thin }); assert.ok(s.entry < 99.9)
})
await test('titolo con pochi scambi: entrare e uscire subito costa la differenza vera tra acquisto e vendita', async () => {
  for (const side of [1, -1]) { setup(); half.INTCUSDT = 0.1; const t = await open('INTCUSDT', side), r = await closePaper(t.id); near(t.entry, 40 * (1 + side * 0.001)); near(r.closed.exit, 40 * (1 - side * 0.001)); near(r.closed.gross, -t.qty * 40 * 0.002, 1e-6); const v = upnlAt(t, { p: 40, a: 40.04, b: 39.96 }); near(v, r.closed.pnl, 1e-6); near(netAt(t, 40), v, 1e-3) }
})
await test('stop con il flusso: si esce al prezzo del book, mai meglio del prezzo che lo ha fatto scattare', async () => {
  setup([[3, () => { half.INTCUSDT = 0.15 }], [4.2, 'INTCUSDT', 39.7]]); const t = await open('INTCUSDT'); await go(8000); const c = closed()[0]; assert.equal(c.how, 'stop'); near(c.exit, 39.7 * 0.9985, 1e-6); assert.ok(c.exit < t.stop)
  setup([[4.2, 'INTCUSDT', 39.7], [4.21, 'INTCUSDT', 40.5]]); await open('INTCUSDT'); await go(8000); near(closed()[0].exit, 39.7, 1e-6)
})
await test('cinque posizioni insieme: ogni stop si muove o chiude entro 1 secondo, una scrittura sola per giro, un solo flusso', async () => {
  for (const side of [1, -1]) {
    const k = (s, pct) => BASE[s] * (1 + side * pct / 100), at = [3.1, 3.3, 3.5, 3.7, 3.9]
    setup([...FIVE.flatMap((s, i) => [[at[i], s, k(s, 0.5)], [at[i] + 0.05, s, k(s, 0.4)]]), ...FIVE.map((s, i) => [8 + i * 0.4, s, k(s, -1)])].sort((a, b) => a[0] - b[0])); await openAll(side); const r = await go(20000)
    assert.equal(r.errors, 0, r.err); assert.equal(r.most, 5); assert.equal(r.end, 'nessuna posizione'); assert.equal(socks.length, 1); const l = closed(); assert.equal(l.length, 5)
    for (const c of l) { const i = FIVE.indexOf(c.perp), m = c.moves[0]; near(m.cross, T0 + at[i] * 1000, 2); assert.ok(m.at - m.cross <= 1000, `${c.perp} ${m.at - m.cross}`); assert.ok(c.closedAt - c.hitAt <= 1000, `${c.perp} ${c.closedAt - c.hitAt}`); assert.ok(side * (m.to - BASE[c.perp]) > 0) }
    near(acc().net, l.reduce((a, c) => a + c.pnl, 0)); assert.equal(acc().outs.length, 0); assert.equal(notes.length, 10); assert.ok(notes.every(n => n.title.startsWith('PROVA') && n.perp))
  }
})
await test('titolo aperto o chiuso mentre il controllo gira: gli altri non perdono niente e il flusso non si ricollega', async () => {
  setup([[2, 'BTCUSDT', 50050], [4.2, () => open('ETHUSDT')], [6.5, 'BTCUSDT', 50250], [6.52, 'BTCUSDT', 50200], [8, 'ETHUSDT', 3015], [8.05, 'ETHUSDT', 3012]]); await open('BTCUSDT'); const r = await go(12000)
  assert.equal(r.errors, 0, r.err); assert.equal(socks.length, 1); for (const [s, t] of [['BTCUSDT', 6500], ['ETHUSDT', 8000]]) { const m = on(s).moves[0]; assert.equal(m.cross, T0 + t, s); assert.ok(m.at - m.cross <= 1000) }
  await closePaper(on('BTCUSDT').id); events = []; await go(3000); assert.deepEqual([...socks.at(-1).on], ['ETHUSDT'])
})
await test('la pagina scrive mentre il controllo lavora: si riprova subito, senza perdere prezzi né aspettare un secondo', async () => {
  const s0 = 6.4; setup([[s0, 'BTCUSDT', 50250], [s0 + 0.01, 'BTCUSDT', 50220]]); await open('BTCUSDT'); await open('ETHUSDT'); let n = 0; const atr = P.atr
  P.atr = async s => { if (clock >= T0 + s0 * 1000 && s === 'BTCUSDT' && n < 3) { n++; const a = acc(); a.v = `pagina${n}` } return atr() } // tre scritture della pagina proprio a metà giro
  const r = await go(10000); assert.equal(r.errors, 0, r.err); assert.equal(n, 3); const m = on('BTCUSDT').moves[0]; assert.ok(m.at - m.cross <= 1000, m.at - m.cross)
})
await test('un titolo muto nel flusso si legge a richieste, gli altri restano in tempo reale', async () => {
  setup([[3, () => muted.add('SOLUSDT')], [12.3, 'BTCUSDT', 50250], [12.35, 'BTCUSDT', 50220], [14, 'SOLUSDT', 150.9]]); await open('BTCUSDT'); await open('SOLUSDT'); const r = await go(20000)
  assert.equal(r.errors, 0, r.err); assert.equal(socks.length, 1, 'nessun ricollegamento per colpa di uno'); const b = on('BTCUSDT').moves[0], s = on('SOLUSDT').moves[0]; assert.equal(b.cross, T0 + 12300); assert.ok(b.at - b.cross <= 1000); assert.ok(s.at <= T0 + 16500, (s.at - T0) / 1000); assert.ok(reads.filter(x => x[1] === 'depth').every(x => x[2] !== 'BTCUSDT' || x[0] < T0 + 2000))
  assert.ok(subs.filter(m => m.op === 'subscribe' && m.args.every(a => a.symbol === 'SOLUSDT')).length >= 1, 'richiesto di nuovo')
})
await test('flusso caduto con cinque posizioni: una sola richiesta al secondo per tutti, stop che lavorano lo stesso', async () => {
  setup([[6, 'ETHUSDT', 3020], [10, 'NVDAUSDT', 187]]); noSocket = true; await openAll(); reads = []; const r = await go(20000); assert.equal(r.errors, 0, r.err); assert.ok(on('ETHUSDT').stop > 3000); assert.equal(closed()[0].perp, 'NVDAUSDT')
  const n = reads.filter(x => ['tickers', 'depth'].includes(x[1])).length; assert.ok(n <= 24, `richieste ${n} in 20 s`)
  R.busy = async () => true; await pricesNow(['BTCUSDT', 'ETHUSDT']); assert.equal(reads.at(-1)[1], 'tickers', 'con Apertura USA al lavoro anche due titoli in una richiesta')
})
await test('una candela incompleta su un titolo non blocca gli altri', async () => {
  setup([[3, 'BTCUSDT', 50250], [3.05, 'BTCUSDT', 50220]]); await open('SOLUSDT'); await open('BTCUSDT'); on('SOLUSDT').at -= 9e5; on('SOLUSDT').mins = on('SOLUSDT').mins?.map(m => ({ ...m, t: m.t - 9e5 })); P.minutes = async () => { throw new Error('giù') }
  const r = await go(8000); assert.ok(r.errors > 0); assert.ok(on('BTCUSDT').moves.length === 1); assert.ok(on('SOLUSDT'))
})
await test('comandi su una posizione non toccano le altre; Regole vale per tutte; ricomincia solo senza posizioni', async () => {
  setup(); await openAll(); const before = structuredClone(acc().ps); await movePaper(on('ETHUSDT').id, 2990); for (const t of acc().ps) assert.equal(t.stop, t.perp === 'ETHUSDT' ? 2990 : before.find(x => x.id === t.id).stop)
  price.SOLUSDT = 149; clock += 500; const c = await checkPaper(on('SOLUSDT').id); assert.equal(c.closed.perp, 'SOLUSDT'); assert.equal(acc().ps.length, 4); assert.equal((await checkPaper(on('BTCUSDT').id)).closed, null); assert.equal(await rulePaper(exitOf(cleanLiqSettings({ v: 2, trailMin: 0.1, trailMax: 0.1 }))), true); assert.ok(acc().ps.every(t => t.rule.trailMin === 0.1))
  await assert.rejects(resetPaper(true), /posizioni aperte/)
})
await test('conto di prima, con una posizione sola su BTC: si legge e continua', async () => {
  setup([[3, 'BTCUSDT', 50250], [3.05, 'BTCUSDT', 50220]]); const t = await open('BTCUSDT'), row = db.tables.wt_meta.find(r => r.key === 'liq:pv:acc'), { ps, outs, ...x } = row.value, { perp, ...old } = ps[0]
  row.value = { ...x, net: 1.49, n: 1, pos: old, out: null }; const v = await paperView(); assert.equal(v.list[0].perp, 'BTCUSDT'); near(v.balance, 2001.49); await go(8000); assert.equal(acc().ps[0].id, t.id); assert.ok(acc().ps[0].stop > 50000); assert.ok(!('pos' in acc())); await closePaper(t.id); assert.equal((await paperTrades()).trades[0].perp, 'BTCUSDT')
})
await test('confronti per titolo e per gruppo; i trade di prima contano su BTC', () => {
  const mk = (perp, pnl) => ({ perp, pnl, R: pnl / 8, how: 'stop', gross: pnl, fees: 0, fund: 0, cash: 0, risk: 8 }), l = [mk('NVDAUSDT', 5), mk('NVDAUSDT', -8), mk('XAUUSDT', 3), mk(undefined, 2), mk('SOLUSDT', 1)]
  assert.deepEqual(byTitle(l)[0][0], 'NVDAUSDT'); near(byTitle(l)[0][1].net, -3); assert.deepEqual(byGroup(l).map(x => [x[0], x[1].n]), [['crypto', 2], ['oro', 1], ['azioni', 2]])
})
for (const [s, n] of results) console.log(s.padEnd(7), n)
const bad = results.filter(r => r[0] !== 'OK').length; console.log(bad ? `${bad} ERRORI` : `${results.length} prove superate`); process.exit(bad ? 1 : 0)
