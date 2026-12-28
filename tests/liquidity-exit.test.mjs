// Prove dell'uscita «Pareggio e segui»: regole, controllo ogni secondo, stop su Bitunix, passaggi tra chiamate, limite di richieste, storico.
// Bitunix, database e orologio finti: nessun ordine vero. node tests/liquidity-exit.test.mjs
import assert from 'node:assert/strict'
import { fakeDb, fakeBitunix } from './fakes.mjs'
import { __setDb, getMeta, setMeta } from '../server/db.js'
import { D, openTrade, guard, setHand, tradesView, withOp, raiseStop, moveTrade } from '../server/liquidity-orders.js'
import { runFollow, F, HANDOVER } from '../server/liquidity-follow.js'
import { R, asLiq, liqSlot, cleanSlots } from '../server/rate.js'
import { followStep, bePrice, exitPhase, replaySignal, cleanLiqSettings, exitOf, tightOf, EXIT_DEFAULTS } from '../shared/liquidity.js'

process.env.BITUNIX_API_KEY = 'finta'; process.env.BITUNIX_SECRET_KEY = 'finta'; process.env.LIVE_TRADING = 'on'
const realPerf = performance.now.bind(performance); let skew = 0; performance.now = () => realPerf() + (skew += 300)
const results = [], test = async (n, fn) => { try { await fn(); results.push(['OK', n]) } catch (e) { results.push(['ERRORE', `${n} · ${e.stack.split('\n').slice(0, 5).join(' ')}`]) } }
const pair = symbol => ({ symbol, maxLeverage: 100, basePrecision: 3, minQty: 0.001, quotePrecision: 2, api: true })
let ex, db, notes, clock, path, hooks
// path(s) = prezzo al secondo s dall'inizio; ogni attesa del controllo fa avanzare l'orologio finto
async function setup({ metas = {}, bx = {} } = {}) {
  clock = 1_800_000_000_000; path = null; hooks = {}
  ex = fakeBitunix({ prices: { BTCUSDT: 10000, NVDAUSDT: 10000 }, available: 1000, ...bx }); ex.clock = () => clock
  db = fakeDb({ wt_meta: [{ key: 'pairs', value: { at: Date.now(), list: [pair('BTCUSDT'), pair('NVDAUSDT')] } }, ...Object.entries(metas).map(([key, value]) => ({ key, value }))], wt_accounts: [], wt_positions: [], wt_subs: [] })
  __setDb(db.client); globalThis.fetch = async (u, i) => (await hooks.fetch?.(u, i)) || ex.fetch(u, i); notes = []
  D.only = null; D.now = () => clock; D.wait = async () => {}; D.notify = async p => { notes.push(p) }; D.nyInfo = () => ({ date: '2026-12-22', minutes: 700, isWeekday: true }); D.context = async () => null
  D.getPairs = async () => [pair('BTCUSDT'), pair('NVDAUSDT')]
  F.stream = () => null; F.price = async l => Object.fromEntries(Object.entries(await D.bx.tickers(l)).map(([k, v]) => [k, v.last])); F.klines = async () => []; F.atr = async () => 0.2; F.busy = async () => false; F.sleep = async ms => { clock += ms; await hooks.tick?.() }
  Object.assign(R, { now: () => clock, sleep: F.sleep, busy: async () => false, take: async () => true })
}
const T = () => db.tables.wt_meta.filter(r => r.key.startsWith('liq:tr:')).map(r => r.value).at(-1)
const open = (side = 1) => openTrade({ symbol: 'BTCUSDT', side, leverage: 10, margin: 50, stop: 10000 - side * 100, target: 10000 + side * 300, ack: ['rischio', 'rr'] }).then(r => { assert.ok(r.trade, JSON.stringify(r.preview?.warnings)); return r.trade })
// fa seguire il prezzo secondo per secondo; lo stop di Bitunix scatta da solo come quello vero
async function run(prices, opt = {}) {
  let i = 0
  const put = () => { const p = prices[Math.min(i, prices.length - 1)]; ex.prices.BTCUSDT = p; trigger(); i++ }
  const old = hooks.tick; hooks.tick = async () => { await old?.(); put() }
  put(); const r = await runFollow({ maxMs: (prices.length + 14) * 1000, ...opt }); hooks.tick = old; return r
}
function trigger() {
  for (const p of [...ex.positions]) for (const t of ex.tpsl.filter(x => x.positionId === p.positionId)) if (p.side * (ex.prices[p.symbol] - t.slPrice) <= 0) {
    const px = t.slPrice, fee = p.qty * (p.entry + px) * 0.0006
    ex.history.push({ positionId: p.positionId, symbol: p.symbol, closePrice: String(px), fee: String(-fee), funding: '0' }); ex.positions = ex.positions.filter(x => x !== p)
  }
}
const up = (side, bp) => 10000 * (1 + side * bp / 10000) // prezzo a bp punti base a favore
const clean0 = R.clean; let epoch = 0; const slHist = []; const track = () => { hooks.fetch = async (u, i) => { if (String(u).includes('/tpsl/modify_order')) slHist.push(+JSON.parse(i.body).slPrice) } }

await test('pareggio netto: commissioni dei due lati e slittamento, long e short: il risultato è zero', () => {
  for (const s of [1, -1]) { const be = bePrice(s, 100, 0.06, 0.02), fill = be * (1 - s * 0.0002); assert.ok(Math.abs(s * (fill - 100) - (100 + fill) * 0.0006) < 1e-9); assert.ok(s * (be - 100) > 0.12) }
})
await test('regole: attesa, scatto a +0,10%, distanza tra 0,20% e 0,35%, stretta a 0,15% dopo il target, mai indietro', () => {
  for (const s of [1, -1]) {
    const be = 100 * (1 + s * 0.0014), x = { side: s, be, target: 100 + s * 2, exit: { ...EXIT_DEFAULTS, trailMax: 0.35 } }, P = d => be * (1 + s * d / 100)
    let st = followStep(x, null, P(0.09), 0.2); assert.equal(st.want, null)
    st = followStep(x, st, P(0.1001), 0.2); assert.equal(st.want, be)
    const dist = (atr, price = P(1)) => { const r = followStep(x, st, price, atr); return s * (r.best - r.want) / r.best * 100 }
    assert.ok(Math.abs(dist(0.2) - 0.3) < 1e-9); assert.ok(Math.abs(dist(0.05) - 0.2) < 1e-9); assert.ok(Math.abs(dist(2) - 0.35) < 1e-9); assert.ok(Math.abs(dist(null) - 0.35) < 1e-9); assert.ok(Math.abs(dist(0.2, 100 + s * 2.1) - 0.15) < 1e-9)
    const hi = followStep(x, st, P(1), 0.2), lo = followStep(x, hi, P(0.5), 0.2); assert.equal(lo.want, hi.want); assert.equal(lo.best, hi.best)
  }
})
for (const s of [1, -1]) {
  const L = s > 0 ? 'long' : 'short'
  await test(`${L}: nessun target su Bitunix; oltre il pareggio e ritorno veloce: esce in pareggio, non in perdita`, async () => {
    await setup(); const t = await open(s); assert.ok(!ex.calls.some(c => c.body.tpPrice)); assert.ok(t.rule && t.be); assert.equal(ex.tpsl.length, 1)
    await run([up(s, 5), up(s, 15), up(s, 32), up(s, 5), up(s, -30)])
    const c = T(); assert.equal(c.status, 'closed'); assert.equal(c.reason, 'pareggio'); assert.ok(c.pnl >= -0.02 && c.pnl < 0.4, c.pnl); assert.ok(notes.some(n => /pareggio protetto/.test(n.title)))
    assert.equal(ex.tpsl.length, 1) // modificato, mai cancellato né duplicato
  })
  await test(`${L}: segue il prezzo, non torna mai indietro, si stringe dopo il target`, async () => {
    await setup(); await open(s); slHist.length = 0; track()
    await run([30, 40, 80, 65, 120, 110, 200, 310, 320, 302].map(b => up(s, b)))
    for (let i = 1; i < slHist.length; i++) assert.ok(s * (slHist[i] - slHist[i - 1]) > 0, slHist.join())
    const c = T(); assert.equal(c.reason, 'stop che segue'); assert.ok(Math.abs(s * (up(s, 320) - c.stop) / up(s, 320) * 100 - 0.15) < 0.01, c.stop); assert.ok(c.R > 1)
  })
}
await test('modifica rifiutata: vale lo stop di prima, si riprova subito, poi riesce; avviso dopo 10 rifiuti', async () => {
  await setup(); await open(); let no = 5, tries = 0
  hooks.fetch = async u => { if (String(u).includes('/tpsl/modify_order')) { tries++; if (no-- > 0) return new Response(JSON.stringify({ code: 10002, msg: 'rifiutato', data: null })) } }
  await run([up(1, 40), up(1, 40), up(1, 40), up(1, 40)]); assert.equal(tries, 6); assert.ok(ex.tpsl[0].slPrice > 10000); assert.equal(T().stop, ex.tpsl[0].slPrice); assert.equal(ex.positions.length, 1)
  await setup(); await open(); hooks.fetch = async u => (String(u).includes('/tpsl/modify_order') ? new Response(JSON.stringify({ code: 10002, msg: 'rifiutato', data: null })) : null)
  await run(Array(15).fill(up(1, 40))); assert.equal(ex.tpsl[0].slPrice, 9900); assert.equal(T().stop, 9900); assert.equal(notes.filter(n => /non aggiornato/.test(n.title)).length, 1); assert.ok(ex.positions.length)
})
await test('il prezzo supera il nuovo stop durante la modifica: chiusura a mercato', async () => {
  await setup(); await open()
  hooks.fetch = async u => { if (String(u).includes('/tpsl/modify_order')) { ex.prices.BTCUSDT = up(1, 3); return new Response(JSON.stringify({ code: 10002, msg: 'stop oltre il prezzo', data: null })) } }
  await run([up(1, 32)]); assert.equal(ex.positions.length, 0); assert.match(T().reason, /a mercato/)
})
await test('risposta persa ma modifica riuscita: riconosciuta come propria, nessuna presa in mano', async () => {
  await setup(); await open(); let once = true
  hooks.fetch = async (u, i) => { if (String(u).includes('/tpsl/modify_order') && once) { once = false; await ex.fetch(u, i); throw new Error('timeout') } }
  await run([up(1, 40), up(1, 40)]); assert.equal(T().hand, undefined); assert.equal(T().stop, ex.tpsl[0].slPrice); assert.ok(T().stop > 10000)
})
await test('chiusa dallo stop mentre lo spostavo: nessun nuovo stop, nessuna chiusura d\'emergenza', async () => {
  await setup(); await open()
  hooks.fetch = async (u, i) => { if (String(u).includes('/tpsl/modify_order')) { ex.prices.BTCUSDT = 9890; trigger(); return new Response(JSON.stringify({ code: 20001, msg: 'order not exist', data: null })) } }
  await run([up(1, 40), 9890, 9890, 9890]); const c = T(); assert.equal(c.status, 'closed'); assert.equal(c.reason, 'stop'); assert.ok(!notes.some(n => /CHIUDI|chiusa subito/.test(n.title))); assert.ok(!ex.tpsl.some(t => t.via === 'tpsl'))
})
await test('due controlli insieme: uno solo lavora; anche forzati, lo stop non torna indietro', async () => {
  await setup(); const t = await open(); slHist.length = 0; track(); ex.prices.BTCUSDT = up(1, 60)
  await Promise.all([withOp(t.id, () => raiseStop(t.id, 10040, up(1, 60))), withOp(t.id, () => raiseStop(t.id, 10030, up(1, 60)), 5000)]); assert.equal(ex.tpsl[0].slPrice, 10040); assert.deepEqual(slHist, [10040])
  await setMeta('liq:follow', { id: 'altro', start: clock, at: clock, ok: clock, on: 1 }); assert.match((await runFollow()).skipped, /già attivo/)
})
await test('passaggio tra due chiamate: la nuova prende il posto, nessun buco oltre 2 secondi', async () => {
  await setup(); await open(); ex.prices.BTCUSDT = up(1, 10); const reads = []
  hooks.fetch = async u => { if (String(u).includes('/market/tickers')) reads.push(clock) }
  let second = null; hooks.tick = async () => { if (!second && clock - 1_800_000_000_000 > HANDOVER + 5000) second = runFollow({ maxMs: 20000 }) }
  const a = await runFollow(); assert.equal(a.end, 'sostituito'); const b = await second; assert.ok(b.loops > 5, JSON.stringify(b))
  const gaps = reads.slice(1).map((x, i) => x - reads[i]); assert.ok(Math.max(...gaps) <= 2000, Math.max(...gaps)); assert.ok(reads.length > 600)
})
await test('controllo interrotto: lo stop resta su Bitunix, si riparte dal prezzo migliore salvato e arriva l\'avviso se fermo oltre un minuto', async () => {
  await setup(); await open(); await run([up(1, 60)], { maxMs: 3000 }); const stop = ex.tpsl[0].slPrice; assert.ok(stop > 10000); assert.ok(!notes.some(n => /fermo/.test(n.title)))
  clock += 150000; await run([up(1, 55)], { maxMs: 3000 }); assert.equal(ex.tpsl[0].slPrice, stop); assert.equal(notes.filter(n => /fermo/.test(n.title)).length, 1)
  await setup(); await open(); hooks.fetch = async u => (String(u).includes('/market/tickers') ? new Response('{}', { status: 500 }) : null)
  await runFollow({ maxMs: 90000 }); assert.equal(notes.filter(n => /non riesce a leggere/.test(n.body)).length, 1)
})
await test('nessun controllo veloce senza posizioni, o con la posizione presa in mano', async () => {
  await setup(); assert.match((await runFollow()).skipped, /nessuna/); const t = await open(); await setHand(t.id, true); const n = ex.calls.length
  assert.match((await runFollow()).skipped, /da gestire/); assert.equal(ex.calls.length, n)
})
await test('stop tolto su Bitunix: rimesso con avviso, anche se presa in mano; altre modifiche = presa in mano con avviso', async () => {
  for (const hand of [false, true]) { await setup(); const t = await open(); if (hand) await setHand(t.id, true); ex.tpsl.length = 0; await guard(); assert.equal(ex.tpsl[0].slPrice, 9900); assert.ok(notes.some(n => /stop rimesso/.test(n.title))); assert.equal(!!T().hand, hand) }
  for (const f of [() => { ex.tpsl[0].slPrice = 9950 }, () => { ex.tpsl[0].tpPrice = 10100 }, () => { ex.positions[0].qty /= 2 }]) {
    await setup(); await open(); f(); await guard(); const t = T(); assert.equal(t.hand?.by, 'bitunix'); assert.equal(notes.filter(n => /presa in mano/.test(n.title)).length, 1)
    const sl = ex.tpsl[0].slPrice; await run([up(1, 60), up(1, 90)]); assert.equal(ex.tpsl[0].slPrice, sl); await guard(); assert.equal(notes.length, 1)
  }
})
await test('presa in mano e restituzione: lo stop attuale resta, poi riparte; il target messo da te si toglie senza lasciare la posizione scoperta', async () => {
  await setup(); const t = await open(); await setHand(t.id, true); ex.tpsl[0].slPrice = 9940; ex.tpsl[0].tpPrice = 10200; await guard()
  const f0 = ex.fetch; ex.fetch = async (u, i) => { const p = new URL(u).pathname; if (p.endsWith('/tpsl/cancel_order')) { const b = JSON.parse(i.body); ex.tpsl.splice(ex.tpsl.findIndex(x => x.id === b.orderId), 1); assert.ok(ex.tpsl.some(x => x.slPrice), 'scoperta'); return new Response(JSON.stringify({ code: 0, data: {} })) } return f0(u, i) }
  const b = await setHand(t.id, false); assert.equal(b.hand, null); assert.equal(b.stop, 9940); assert.equal(ex.tpsl.length, 1); assert.ok(!ex.tpsl[0].tpPrice)
  await run([up(1, 60), up(1, 60)]); assert.ok(ex.tpsl[0].slPrice > 10000); await assert.rejects(moveTrade(t.id, { stop: 9950 }), /avvicinare/)
})
await test('posizioni aperte prima, senza la nuova uscita: non cambiano (stop e target su Bitunix)', async () => {
  await setup({ metas: { 'liq:settings': { exitOn: false } } }); await open(); assert.equal(ex.tpsl[0].tpPrice, 10300); await setMeta('liq:settings', {}); await run([up(1, 80)]); await guard(); assert.equal(ex.tpsl[0].slPrice, 9900); assert.equal(T().rule, null)
})
await test('pagina: stato, profitto bloccato e cashback a parte', async () => {
  await setup(); await open(); let v = (await tradesView({ BTCUSDT: 10000 })).open[0]; assert.equal(v.phase, 'attesa'); assert.equal(v.locked, null)
  await run([up(1, 60)], { maxMs: 2500 }); v = (await tradesView({ BTCUSDT: up(1, 60) })).open[0]; assert.equal(v.phase, 'segue'); assert.ok(v.locked > 0 && v.locked < v.upnl); assert.ok(Math.abs(v.cashback - v.qty * 20060 * 0.0006 * 0.3) < 0.02)
})
await test('limite di richieste comune: 5 al secondo in tutto, 2 con Apertura USA al lavoro, posti riservati alle posizioni', async () => {
  for (const [busy, max, cand] of [[false, 5, 3], [true, 2, 1]]) for (const kind of ['pos', 'candele']) {
    await setup(); clock += (epoch += 1e7); const taken = new Set(), at = []
    R.busy = async () => busy; R.take = async k => (taken.has(k) ? false : !!taken.add(k)); R.clean = async () => {}
    for (let i = 0; i < 20; i++) { await liqSlot(kind); at.push(Math.floor(clock / 1000)) }
    assert.equal(Math.max(...Object.values(at.reduce((m, s) => ({ ...m, [s]: (m[s] || 0) + 1 }), {}))), kind === 'pos' ? max : cand)
  }
  await setup(); await setMeta('liq:rate:1799999900:0', 1); await setMeta('liq:rate:1799999999:0', 1); R.clean = clean0; await cleanSlots(); assert.deepEqual(db.tables.wt_meta.filter(r => r.key.startsWith('liq:rate')).map(r => r.key), ['liq:rate:1799999999:0'])
  let n = 0; await setup(); R.take = async () => { n++; return true }; const bx = await import('../server/bitunix.js'); await bx.tickers(['BTCUSDT']); assert.equal(n, 0); await asLiq('pos', () => bx.tickers(['BTCUSDT'])); assert.equal(n, 1)
})
// candele da 1 minuto: 80 minuti piatti (ATR piccolo), poi quelle indicate [apertura, massimo, minimo, chiusura] in punti base a favore
const bars = (side, list) => { const t0 = 1_800_000_000_000 - 80 * 60000, f = b => 100 * (1 + side * b / 10000); return [...Array.from({ length: 80 }, (_, i) => [0, 3, -3, 0]), ...list].map(([o, h, l, c], i) => ({ t: t0 + i * 60000, o: f(o), h: Math.max(f(h), f(l)), l: Math.min(f(h), f(l)), c: f(c) })) }
await test('storico a 1 minuto: pareggio prima dello stop, uscita stretta, casi dubbi al peggio e segnati', () => {
  const s = cleanLiqSettings(), cfg = { exit: exitOf(s), tight: tightOf(s) }
  for (const side of [1, -1]) {
    const sg = { side, entry: 100, stop: 100 - side, targets: [{ p: 100 + side * 2 }], rr: 1.6, at: 1_800_000_000_000 }, go = l => replaySignal(sg, bars(side, l), cfg)
    let x = go([[0, 30, 14, 28], [28, 30, 5, 5], [5, 5, -110, -100]]); assert.ok(x.n.on && x.n.how === 'pareggio' && Math.abs(x.n.R) < 0.02, JSON.stringify(x.n)); assert.equal(x.b.how, 'stop'); assert.ok(x.b.R < -0.98); assert.ok(!x.n.amb && x.done)
    x = go([[0, 40, -110, 0]]); assert.equal(x.n.how, 'stop'); assert.ok(x.n.amb && !x.n.on) // stop e pareggio nella stessa candela: conta lo stop
    x = go([[0, 30, -5, 20], [20, 20, -120, -110]]); assert.ok(x.n.amb && x.n.how === 'pareggio')
    x = go([[0, 20, 5, 18], [18, 18, -110, -100]]); assert.ok(x.s.on && !x.n.on); assert.equal(x.n.how, 'stop')
    const a = bars(side, [[0, 14, 0, 12], [14, 28, 14, 27], [27, 42, 27, 41], [41, 58, 41, 57], [57, 74, 57, 73], [73, 90, 73, 88], [88, 88, 0, 0], [0, 0, -120, -110]]), whole = replaySignal(sg, a, cfg), half = replaySignal(sg, a.slice(3), cfg, replaySignal(sg, a.slice(0, 82), cfg)); assert.equal(whole.n.how, 'segue', JSON.stringify(whole.n)); assert.ok(Math.abs(whole.n.R - half.n.R) < 1e-9); assert.ok(whole.n.R > 0.4, JSON.stringify(whole))
  }
})
for (const [s, n] of results) console.log(`${s.padEnd(7)} ${n}`)
const bad = results.filter(r => r[0] !== 'OK').length
console.log(`\n${results.length - bad} prove superate${bad ? `, ${bad} fallite` : ''}`)
process.exit(bad ? 1 : 0)
