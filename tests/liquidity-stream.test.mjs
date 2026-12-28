// Prove del controllo con il flusso in tempo reale di Bitunix (shared/stream.js), per Prova e Reale: scatto toccato per un attimo,
// flusso che cade e riprende, passaggio tra due chiamate, controllo che aspetta, long e short. Flusso, exchange, database e orologio finti:
// nessun ordine vero. node tests/liquidity-stream.test.mjs
import assert from 'node:assert/strict'
import { fakeDb, fakeBitunix } from './fakes.mjs'
import { __setDb, getMeta, setMeta } from '../server/db.js'
import { createStream } from '../shared/stream.js'
import { B } from '../server/liquidity-beat.js'
import { P, runPaper, openPaper, checkPaper, movePaper, autoPaper, rulePaper, paperView, paperTrades, HANDOVER, __reset } from '../server/liquidity-paper.js'
import { D, openTrade, tradesView, ruleTrades } from '../server/liquidity-orders.js'
import { pricesNow } from '../server/liquidity-prices.js'
import { runFollow, F } from '../server/liquidity-follow.js'
import { R } from '../server/rate.js'
import { cleanLiqSettings, exitOf, riseAt, EXIT_DEFAULTS } from '../shared/liquidity.js'

Object.assign(process.env, { BITUNIX_API_KEY: 'finta', BITUNIX_SECRET_KEY: 'finta', LIVE_TRADING: 'on' })
const perf = performance.now.bind(performance); let skew = 0; performance.now = () => perf() + (skew += 300)
const results = [], test = async (n, fn) => { try { await fn(); results.push(['OK', n]) } catch (e) { results.push(['ERRORE', `${n} · ${e.stack.split('\n').slice(0, 6).join(' ')}`]) } }
const T0 = 1_800_000_000_000, PX = 50000, M1 = 60000, SYM = 'BTCUSDT'
let clock, db, ex, notes, socks, events, price, gen, beats, reads, noSocket, onTime
// Flusso finto: riceve gli scambi programmati finché è aperto
class Sock { constructor() { if (noSocket) throw new Error('rete'); this.readyState = 0; this.sent = []; socks.push(this); queueMicrotask(() => { if (this.readyState === 0) { this.readyState = 1; this.onopen?.() } }) } send(x) { this.sent.push(JSON.parse(x)) } close() { this.readyState = 3 } fail() { this.readyState = 3; this.onclose?.() } emit(m) { this.onmessage?.({ data: JSON.stringify(m) }) } }
const cast = (ch, data) => socks.filter(s => s.readyState === 1).forEach(s => s.emit({ ch, symbol: SYM, ts: clock, data }))
const trade = p => { price = p; stops(); cast('trade', [{ p: String(p), v: '1', s: 'buy' }]) }
const micro = async (n = 40) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)) }
// il tempo passa solo qui: a ogni istante escono gli scambi programmati [secondo, prezzo]; un'attesa nuova prende il posto di quella di prima
async function sleep(ms) {
  const me = ++gen, end = clock + ms
  while (clock < end && me === gen) {
    const next = events[0] && T0 + events[0][0] * 1000 <= end ? events.shift() : null, to = next ? Math.max(clock, T0 + next[0] * 1000) : end, was = clock
    clock = to
    for (let b = Math.floor(was / 2000) + 1; b * 2000 <= to; b++) { cast('ticker', { la: String(price) }); for (const f of beats) await f() }
    if (next) { typeof next[1] === 'function' ? next[1]() : trade(next[1]) }
    await onTime?.()
    await micro(6)
  }
}
const stops = () => { if (!ex) return; ex.prices[SYM] = price; for (const p of [...ex.positions]) for (const t of ex.tpsl.filter(x => x.positionId === p.positionId)) if (p.side * (price - t.slPrice) <= 0) { ex.history.push({ positionId: p.positionId, symbol: SYM, closePrice: String(t.slPrice), fee: '-0.1', funding: '0' }); ex.positions = ex.positions.filter(x => x !== p) } }
const pair = { symbol: SYM, maxLeverage: 100, basePrecision: 4, minQty: 0.0001, quotePrecision: 1, api: true }
function setup(ev = [], base = PX) {
  clock = T0; price = base; events = ev.map(([s, p]) => [s, p]); gen = 0; socks = []; notes = []; beats = new Set(); reads = []; noSocket = false; onTime = null; __reset()
  ex = fakeBitunix({ prices: { [SYM]: base }, available: 1000 }); ex.clock = () => clock
  db = fakeDb({ wt_meta: [{ key: 'pairs', value: { at: Date.now(), list: [pair] } }], wt_accounts: [], wt_positions: [], wt_subs: [] }); __setDb(db.client)
  globalThis.fetch = async (u, i) => { const x = new URL(u); if (x.pathname.endsWith('/market/depth')) { reads.push(clock); return new Response(JSON.stringify({ code: 0, data: { asks: [[String(price * 1.0001), '1']], bids: [[String(price * 0.9999), '1']] } })) } if (x.pathname.endsWith('/get_funding_rate_history')) return new Response('{"code":0,"data":[]}'); if (x.pathname.endsWith('/market/kline')) return new Response(JSON.stringify({ code: 0, data: candles() })); return ex.fetch(u, i) }
  const stream = symbols => createStream({ Socket: Sock, symbols, now: () => clock })
  Object.assign(P, { stream: () => stream([SYM]), prices: pricesNow, now: () => clock, sleep, notify: async p => { notes.push(p) }, atr: async () => 0.2, slip: async () => 0.01, context: async () => ({ zones: [], atr: PX * 0.002, bars: [] }) })
  Object.assign(F, { stream, klines: async () => candles().map(k => ({ t: k.time, o: +k.open, h: +k.high, l: +k.low, c: +k.close })), sleep, atr: async () => 0.2, busy: async () => false })
  Object.assign(D, { now: () => clock, wait: async () => {}, notify: async p => { notes.push(p) }, nyInfo: () => ({ date: '2026-12-22', minutes: 700, isWeekday: true }), context: async () => null, atr: async () => 0.2, getPairs: async () => [pair] })
  Object.assign(R, { now: () => clock, sleep: async () => {}, busy: async () => false, take: async () => true, clean: async () => {} })
  B.every = fn => { beats.add(fn); return () => beats.delete(fn) }
  hist = []
}
// candele di Bitunix a richiesta: solo minuti chiusi, da tutti i prezzi (anche quelli che il flusso ha perso)
let hist = []
const candles = () => { const cur = Math.floor(clock / M1) * M1, out = []; for (let t = cur - 15 * M1; t < cur; t += M1) { const l = hist.filter(([s]) => T0 + s * 1000 >= t && T0 + s * 1000 < t + M1).map(x => x[1]), o = hist.filter(([s]) => T0 + s * 1000 < t).at(-1)?.[1] ?? PX; const a = [o, ...l]; out.push({ time: t, open: o, high: Math.max(...a), low: Math.min(...a), close: a.at(-1), baseVol: 1 }) } return out }
const at = (side, pct) => Math.round(PX * (1 + side * pct / 100) * 10) / 10
const acc = () => { const a = db.tables.wt_meta.find(r => r.key === 'liq:pv:acc').value; return { ...a, pos: a.ps[0] || null } }
const closed = () => db.tables.wt_meta.filter(r => r.key.startsWith('liq:pv:tr:')).map(r => r.value)
const go = maxMs => { const l = db.tables.wt_meta.find(r => r.key === 'liq:pv:follow'); if (l) l.value = { ...l.value, on: 0 }; return runPaper({ maxMs }) }
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`)
const T = () => db.tables.wt_meta.filter(r => r.key.startsWith('liq:tr:')).map(r => r.value).at(-1)
const real = (side = 1) => openTrade({ symbol: SYM, side, leverage: 10, margin: 50, stop: at(side, -1), target: at(side, 3), ack: ['rischio', 'rr'] }).then(r => { assert.ok(r.trade, JSON.stringify(r.preview?.blocks)); return r.trade })

await test('impostazioni: distanza 0,20% fissa; quelle salvate con i valori di prima si aggiornano, quelle scelte da me no', () => {
  const s = cleanLiqSettings({}); assert.equal(s.trailMin, 0.2); assert.equal(s.trailMax, 0.2)
  assert.equal(cleanLiqSettings({ trailMin: 0.2, trailMax: 0.35 }).trailMax, 0.2); assert.equal(cleanLiqSettings({ trailMin: 0.2, trailMax: 0.5 }).trailMax, 0.5)
  assert.equal(cleanLiqSettings({ ...s, trailMax: 0.35 }).trailMax, 0.35, 'rimesso a mano dopo: resta')
})
await test('prezzo a cui lo stop comincerà a muoversi: lì si muove davvero, un attimo prima no', async () => {
  for (const s of [1, -1]) for (const on of [false, true]) {
    setup([[1, at(s, on ? 0.6 : 0.05)]]); await openPaper({ symbol: SYM, side: s, leverage: 10, margin: 200 }); await go(3000)
    const v = (await paperView()).list[0], before = v.stop, k = p => Math.round(p * 10) / 10; assert.equal(v.phase === 'attesa', !on)
    events = [[4, k(v.rise - s * 0.4)]]; await go(3000); assert.equal(acc().pos.stop, before)
    events = [[8, k(v.rise + s * 0.2)]]; clock = T0 + 7000; await go(3000); assert.ok(s * (acc().pos.stop - before) > 0, `${s} ${on} ${v.rise} ${before} ${acc().pos.stop}`)
  }
})
for (const s of [1, -1]) {
  const L = s > 0 ? 'long' : 'short'
  await test(`Prova, ${L}: scatto toccato per un attimo e prezzo ancora oltre il pareggio: lo stop si muove entro 1 secondo, con ora e ritardo salvati`, async () => {
    setup([[1, at(s, 0.1)], [3.4, at(s, 0.3)], [3.5, at(s, 0.2)]]); await openPaper({ symbol: SYM, side: s, leverage: 10, margin: 200 }); const r = await go(8000), t = acc().pos, m = t.moves[0]
    assert.equal(r.via.richieste || 0, r.via.richieste ? 1 : 0, 'solo il primo giro, mentre si collega'); assert.ok(s * (t.stop - t.be) >= 0); assert.equal(t.moves.length, 1)
    assert.equal(m.cross, T0 + 3400); assert.ok(m.at - m.cross <= 1000, m.at - m.cross); assert.equal(m.est, false); assert.deepEqual(t.lag, { n: 1, sum: m.at - m.cross, max: m.at - m.cross }); near(t.maxP, at(s, 0.3))
  })
  await test(`Prova, ${L}: massimo tra due controlli e prezzo già tornato oltre il nuovo stop: chiude subito al prezzo di adesso`, async () => {
    setup([[2.2, at(s, 0.5)], [2.2, at(s, 0.05)]]); await openPaper({ symbol: SYM, side: s, leverage: 10, margin: 200 }); await go(8000)
    const c = closed()[0]; assert.ok(c, 'chiusa'); near(c.exit, at(s, 0.05) * (1 - s * 0.0001), 0.01); assert.ok(c.closedAt - (T0 + 2200) <= 1000); assert.equal(c.moves.length, 1)
  })
  await test(`Prova, ${L}: lo stop toccato per un attimo chiude entro 1 secondo; se il mercato lo salta vale il primo prezzo disponibile`, async () => {
    for (const [hit, name] of [[0.3, 'toccato'], [0.45, 'saltato']]) {
      setup([[1, at(s, -0.1)], [5.3, at(s, -hit)], [5.35, at(s, 0)]]); const { pos } = await openPaper({ symbol: SYM, side: s, leverage: 10, margin: 200 }); await go(9000); const c = closed()[0]
      assert.ok(c, name); near(c.exit, at(s, -hit) * (1 - s * 0.0001), 0.2); if (hit === 0.3) near(at(s, -hit), pos.stop, 0.2); assert.equal(c.how, 'stop'); assert.equal(c.hitAt, T0 + 5300); assert.ok(c.closedAt - c.hitAt <= 1000); assert.equal(closed().length, 1); assert.equal(notes.length, 1)
    }
  })
  await test(`Reale, ${L}: scatto toccato per un attimo: stop su Bitunix entro 1 secondo, con ora e ritardo; il prezzo di prossimo spostamento è nella pagina`, async () => {
    setup([[1, at(s, 0.1)], [3.4, at(s, 0.5)], [3.5, at(s, 0.4)]]); await real(s); const r = await runFollow({ maxMs: 8000 }), t = T(), m = t.moves[0]
    assert.equal(r.errors, 0, r.err); near(ex.tpsl[0].slPrice, at(s, 0.5) * (1 - s * 0.002), 0.11); assert.equal(t.stop, ex.tpsl[0].slPrice); assert.equal(m.cross, T0 + 3400); assert.ok(m.at - m.cross <= 1000); assert.equal(t.lag.n, t.moves.length); assert.equal(ex.positions.length, 1)
    const v = (await tradesView({ [SYM]: price })).open[0]; near(v.rise, riseAt({ side: s, be: t.be, exit: t.rule, stop: t.stop, on: true }, 0.2)); assert.ok(s * (v.rise - at(s, 0.5)) > 0)
  })
  await test(`Reale, ${L}: massimo tra due controlli e prezzo già oltre il nuovo stop: confermato con una richiesta, poi chiude a mercato`, async () => {
    setup([[2.2, at(s, 0.6)], [2.2, at(s, 0.1)]]); await real(s); const n = reads.length; await runFollow({ maxMs: 12000 }); assert.equal(ex.positions.length, 0); assert.ok(reads.length > n); assert.match(T().reason, /a mercato/)
  })
  await test(`Prova, ${L}: il flusso cade: richieste ogni secondo, stop spostato lo stesso; poi si ricollega da solo`, async () => {
    setup([[1, at(s, 0.1)], [4, () => { noSocket = true; socks.forEach(x => x.readyState === 1 && x.fail()) }], [6.5, at(s, 0.3)], [15, () => { noSocket = false }], [40, at(s, 0.6)]]); await openPaper({ symbol: SYM, side: s, leverage: 10, margin: 200 }); const r = await go(45000), t = acc().pos
    assert.ok(r.via.richieste >= 9 && r.via.flusso >= 20, JSON.stringify(r.via)); assert.equal(r.errors, 0, r.err); assert.ok(t.moves[0].at <= T0 + 8000, 'con le richieste'); const m = t.moves.at(-1); assert.ok(m.cross === T0 + 40000 && m.at - m.cross <= 1000); assert.ok(socks.length >= 2)
  })
}
await test('flusso muto ma aperto: dopo 4 secondi si legge a richieste, dopo 8 si ricollega', () => {
  setup(); const f = createStream({ Socket: Sock, symbols: [SYM], now: () => clock }); const s = socks[0]; s.readyState = 1; s.onopen(); assert.equal(s.sent[0].args.length, 3); assert.equal(f.alive(SYM), false); cast('ticker', { la: '100' }); assert.equal(f.alive(SYM), true)
  clock += 4500; f.poll(); assert.equal(f.alive(SYM), false); assert.equal(socks.length, 1); clock += 4000; f.poll(); clock += 1000; f.poll(); assert.equal(socks.length, 2); f.close(); assert.ok(socks.every(x => x.readyState === 3))
})
await test('flusso: scambi in ordine, massimi e minimi nuovi della candela, un prezzo sballato isolato non conta', () => {
  setup(); const f = createStream({ Socket: Sock, symbols: [SYM], now: () => clock }); socks[0].readyState = 1
  cast('trade', [{ p: '103' }, { p: '102' }, { p: '101' }]); assert.deepEqual(f.take(SYM).map(x => x.p), [101, 102, 103])
  const k = (h, l, c) => cast('market_kline_1min', { o: '101', h: String(h), l: String(l), c: String(c) }); k(103, 101, 102); assert.deepEqual(f.take(SYM).map(x => x.p), [102]); k(103.5, 100.8, 102); assert.deepEqual(f.take(SYM).map(x => x.p), [103.5, 100.8, 102])
  cast('trade', [{ p: '150' }]); cast('trade', [{ p: '102' }]); assert.deepEqual(f.take(SYM).map(x => x.p), [102]); cast('trade', [{ p: '110' }]); cast('trade', [{ p: '110.1' }]); assert.deepEqual(f.take(SYM).map(x => x.p), [110.1], 'confermato dal successivo'); f.close()
})
await test('passaggio tra due chiamate, con il flusso: uno scatto proprio in mezzo non sfugge e nessun controllo doppio', async () => {
  for (const kind of ['prova', 'reale']) {
    const s0 = HANDOVER / 1000 + 5; setup([[2, at(1, 0.1)], [s0 + 0.6, at(1, 0.5)], [s0 + 0.7, at(1, 0.4)]]); let second = null
    if (kind === 'prova') await openPaper({ symbol: SYM, side: 1, leverage: 10, margin: 200 }); else await real(1)
    const run = kind === 'prova' ? runPaper : runFollow; onTime = () => { if (!second && clock >= T0 + s0 * 1000) second = run({ maxMs: 8000 }) }
    const a = await run(); assert.equal(a.end, 'sostituito', kind); await second; const t = kind === 'prova' ? acc().pos : T()
    assert.ok(t.moves?.length >= 1, kind); const st = t.stop; assert.ok(st > PX, `${kind} ${st}`); assert.ok(t.moves[0].at <= T0 + (s0 + 3) * 1000, `${kind}: ${(t.moves[0].at - T0) / 1000}`); assert.ok(!notes.some(n => /fermo/.test(n.title)))
  }
})
await test('giro fermo ad aspettare un prezzo per 20 secondi: risulta vivo e nessun altro parte al suo posto; fermo troppo a lungo, si può sostituire', async () => {
  setup(); await openPaper({ symbol: SYM, side: 1, leverage: 10, margin: 200 }); noSocket = true; let free; const wait = new Promise(r => { free = r }); P.prices = () => wait
  const a = runPaper({ maxMs: 60000 }); await micro(); const old = (await getMeta('liq:pv:follow')).id
  for (let i = 0; i < 10; i++) { clock += 2000; for (const f of beats) await f(); assert.match((await runPaper({ maxMs: 1000 })).skipped || '', /già attivo/, `a ${i * 2} s`) }
  assert.equal((await getMeta('liq:pv:follow')).id, old); assert.equal((await paperView()).fresh, true)
  for (let i = 0; i < 20; i++) { clock += 2000; for (const f of beats) await f() } assert.ok(clock - (await getMeta('liq:pv:follow')).at > 8000)
  // un segnale in ritardo del vecchio non cancella il turno del nuovo
  await setMeta('liq:pv:follow', { id: 'nuovo', on: 1, start: clock, at: clock }); clock += 100; for (const f of beats) await f(); assert.equal((await getMeta('liq:pv:follow')).id, 'nuovo'); free({ [SYM]: { p: PX } }); assert.equal((await a).end, 'sostituito')
})
await test('pagina: «Stop toccato» chiede la verifica; il server chiude solo se è vero, e insieme al controllo una volta sola', async () => {
  setup(); const { pos } = await openPaper({ symbol: SYM, side: 1, leverage: 10, margin: 200 }); assert.equal((await checkPaper(pos.id)).closed, null); assert.ok(acc().pos)
  price = pos.stop - 1; clock += 1000; const r = await Promise.allSettled([checkPaper(pos.id), checkPaper(pos.id), go(3000)]); assert.equal(closed().length, 1); assert.equal(acc().pos, null); near(closed()[0].exit, (pos.stop - 1) * 0.9999, 0.01); near(acc().net, closed()[0].pnl); assert.equal(notes.length, 1); assert.ok(r.some(x => x.value?.closed))
})
await test('caso del 28/12: stop portato a mano oltre la distanza, poi «Torna automatico»: resta il più favorevole, e si vede chi l\'ha messo', async () => {
  setup([[1, at(1, 0.4)]]); const { pos } = await openPaper({ symbol: SYM, side: 1, leverage: 10, margin: 200 }); await go(3000); const auto = acc().pos.stop; assert.ok(auto <= at(1, 0.4) * 0.998 + 0.11, 'da solo mai più vicino dello 0,20%')
  await movePaper(pos.id, at(1, 0.3)); const r = await autoPaper(pos.id); assert.equal(r.pos.stop, at(1, 0.3)); assert.deepEqual(r.pos.moves.map(m => m.by || 'mano'), ['app', 'mano'])
})
await test('valori cambiati in Regole e applicati alla posizione aperta: più stretti avvicinano lo stop, più larghi non lo allontanano (Prova e Reale)', async () => {
  const rule = d => exitOf(cleanLiqSettings({ v: 2, trailMin: d, trailMax: d }))
  for (const kind of ['prova', 'reale']) {
    setup([[1, at(1, 0.6)]]); kind === 'prova' ? await openPaper({ symbol: SYM, side: 1, leverage: 10, margin: 200 }) : await real(1); const run = m => { const l = db.tables.wt_meta.find(r => r.key === (kind === 'prova' ? 'liq:pv:follow' : 'liq:follow')); if (l) l.value = { ...l.value, on: 0 }; return (kind === 'prova' ? runPaper : runFollow)({ maxMs: m }) }
    const stop = () => (kind === 'prova' ? acc().pos : T()).stop, set = r => (kind === 'prova' ? rulePaper(r) : ruleTrades(r)); await run(4000); const a = stop(); near(a, at(1, 0.6) * 0.998, 0.11)
    await set(rule(0.5)); await run(4000); assert.equal(stop(), a, kind); await set(rule(0.1)); await run(4000); near(stop(), at(1, 0.6) * 0.999, 0.11)
  }
  setup(); assert.equal(await rulePaper(EXIT_DEFAULTS), false); assert.equal((await ruleTrades(EXIT_DEFAULTS)).n, 0)
})
await test('scatto non visto dal flusso: lo dice la candela da 1 minuto appena chiusa, segnato come recuperato', async () => {
  for (const kind of ['prova', 'reale']) {
    setup([[59, at(1, 0.1)], [130, at(1, 0.45)]]); kind === 'prova' ? await openPaper({ symbol: SYM, side: 1, leverage: 10, margin: 200 }) : await real(1)
    if (kind === 'reale') { noSocket = true }
    hist = [[0, PX], [59, at(1, 0.1)], [90, at(1, 0.5)], [91, at(1, 0.4)]]; events = [[59, at(1, 0.1)], [92, at(1, 0.4)]]; if (kind === 'prova') events[1][1] = at(1, 0.15)
    await (kind === 'prova' ? runPaper : runFollow)({ maxMs: 130000 }); const t = kind === 'prova' ? closed()[0] || acc().pos : T(), m = t.moves.find(x => x.est); assert.ok(m, `${kind} ${JSON.stringify(t.moves)}`); assert.ok(m.at < T0 + 127000)
  }
})
for (const [s, n] of results) console.log(s.padEnd(7), n)
const bad = results.filter(r => r[0] !== 'OK').length; console.log(bad ? `${bad} ERRORI` : `${results.length} prove superate`); process.exit(bad ? 1 : 0)
