// Prove dell'automatico di Liquidità (server/liquidity-auto.js) con Bitunix e database finti: nessun ordine vero.
// node tests/liquidity-auto.test.mjs
import assert from 'node:assert/strict'
import { fakeDb, fakeBitunix } from './fakes.mjs'
import { __setDb, getMeta, setMeta } from '../server/db.js'
import { D, dayStats, closeTrade, setHand, tradesView, openTrade, guard } from '../server/liquidity-orders.js'
import { A, setAuto, getAuto, autoSignal, autoTick, autoInfo, autoHistory, closeAll } from '../server/liquidity-auto.js'
import { autoWants, cleanLiqSettings } from '../shared/liquidity.js'

process.env.BITUNIX_API_KEY = 'finta'; process.env.BITUNIX_SECRET_KEY = 'finta'; process.env.LIVE_TRADING = 'on'
const realPerf = performance.now.bind(performance); let skew = 0; performance.now = () => realPerf() + (skew += 300)
const results = [], test = async (n, fn) => { try { await fn(); results.push(['OK', n]) } catch (e) { results.push(['ERRORE', `${n} · ${e.stack.split('\n').slice(0, 5).join(' ')}`]) } }
const P = ['BTCUSDT', 'NVDAUSDT', 'TSLAUSDT'], pair = symbol => ({ symbol, maxLeverage: 100, basePrecision: 3, minQty: 0.001, quotePrecision: 2, api: true })
let ex, db, notes, clock
async function setup({ mode = 'real', metas = {}, bx = {}, accounts = [], minutes = 700 } = {}) {
  clock = 1_800_000_000_000
  ex = fakeBitunix({ prices: Object.fromEntries(P.map(p => [p, 10000])), available: 3000, ...bx }); ex.clock = () => clock
  db = fakeDb({ wt_meta: Object.entries({ 'liq:auto': { mode, at: 1 }, ...metas }).map(([key, value]) => ({ key, value })), wt_accounts: accounts, wt_positions: [], wt_subs: [] })
  __setDb(db.client); globalThis.fetch = ex.fetch; notes = []
  D.only = null; D.now = () => clock; D.wait = async ms => { clock += ms; await null }; D.notify = async p => { notes.push(p) }; D.nyInfo = () => ({ date: '2026-12-22', minutes, isWeekday: true }); D.context = async () => null; D.getPairs = async () => P.map(pair)
  A.opened = () => { A.n = (A.n || 0) + 1 }
}
let n = 0
const sg = (x = {}) => { const side = x.side || 1, e = 10000, s = { symbol: 'BTCUSDT', tf: '5m', kind: 'sweep', side, grade: 'A', good: true, advice: side > 0 ? 'long' : 'short', reason: 'x', t: clock - 303000, at: clock - 3000, entry: e, stop: e - side * 100, targets: [{ p: e + side * 300, why: 'y' }], rr: 2.4, truth: 'falsa', ...x }; return { ...s, id: `${s.at}:${s.symbol}:${s.kind}:${++n}` } }
const go = async s => { await setMeta(`liq:sig:${s.id}`, s); return autoSignal(s) }
const opens = () => ex.calls.filter(c => c.body.tradeSide === 'OPEN')
const closed = (i, R, ago = 5) => { const at = 1_800_000_000_000 - ago * 60000; return { [`liq:tr:17000000000${i}`]: { id: `17000000000${i}`, perp: 'ETHUSDT', side: 1, status: 'closed', R, pnl: R * 8, closedAt: at, openedAt: at - 1000, final: true, reason: 'x' } } }

await test('spento di base: nessun ordine e nessuna registrazione; Vero solo con la conferma e gli ordini permessi', async () => {
  await setup(); await setMeta('liq:auto', null); assert.equal((await getAuto()).mode, 'off'); assert.equal(await go(sg()), null); assert.equal(ex.calls.length, 0)
  await assert.rejects(setAuto('real'), /conferma/); await assert.rejects(setAuto('boh', true), /non valida/); process.env.LIVE_TRADING = 'off'; await assert.rejects(setAuto('real', true), /spenti/); process.env.LIVE_TRADING = 'on'
  assert.equal((await setAuto('real', true)).mode, 'real')
})
for (const side of [1, -1]) await test(`vero, ${side > 0 ? 'long' : 'short'}: apre nel lato suggerito con lo stop del segnale, senza target, margine dal rischio, notifica`, async () => {
  await setup(); const r = await go(sg({ side })); assert.equal(r.result, 'aperto', r.why); const o = opens(); assert.equal(o.length, 1); assert.equal(o[0].body.side, side > 0 ? 'BUY' : 'SELL'); assert.equal(+o[0].body.slPrice, 10000 - side * 100); assert.ok(!o[0].body.tpPrice)
  const t = (await D.listTrades())[0]; assert.ok(t.auto && t.rule); assert.ok(Math.abs(t.risk - 8) < 0.2, t.risk); assert.ok(notes.some(x => /aperto dall'automatico/.test(x.title)))
})
await test('segnale ripetuto o due giri insieme: un ordine solo; stesso titolo: un ordine solo', async () => {
  await setup(); const s = sg(), r = await Promise.all([go(s), go(s)]); assert.equal(opens().length, 1); assert.equal(r.filter(Boolean).length, 1); assert.equal(await autoSignal(s), null)
  assert.match((await go(sg({ kind: 'retest' }))).why, /già una posizione/); assert.equal(opens().length, 1)
  await setup(); const q = await Promise.all([go(sg()), go(sg({ kind: 'falso' }))]); assert.equal(opens().length, 1); assert.deepEqual(q.map(x => x.result).sort(), ['aperto', 'saltato'])
})
await test('posizioni massime insieme, anche con segnali contemporanei', async () => {
  await setup(); const r = await Promise.all(P.map(p => go(sg({ symbol: p })))); assert.equal(opens().length, 2); assert.match(r.find(x => x.result === 'saltato').why, /massimo è 2/)
})
await test('in ritardo, finito o prezzo lontano: non entra, con il motivo registrato e la notifica', async () => {
  await setup(); let r = await go(sg({ at: clock - 130000, t: clock - 430000 })); assert.match(r.why, /ritardo: 2.2 minuti/); assert.ok(notes.some(x => /non aperta/.test(x.title) && /ritardo/.test(x.body)))
  ex.prices.BTCUSDT = 10030; r = await go(sg()); assert.match(r.why, /allontanato/)
  ex.prices.BTCUSDT = 9890; r = await go(sg()); assert.match(r.why, /finito/)
  assert.equal(opens().length, 0); assert.equal((await autoHistory()).skipped.length, 3)
})
await test('filtri: titoli, comportamenti, voto, convenienti; «aspetta il retest» mai', () => {
  const s = cleanLiqSettings(), g = { symbol: 'BTCUSDT', kind: 'sweep', grade: 'B', good: true, side: 1, advice: 'long' }
  assert.ok(autoWants(s, g)); assert.ok(!autoWants(s, { ...g, grade: 'C', advice: 'fuori' })); assert.ok(!autoWants(s, { ...g, good: false, advice: 'fuori' })); assert.ok(!autoWants({ ...s, autoGood: false }, { ...g, good: false, advice: 'retest' })); assert.ok(autoWants({ ...s, autoGood: false }, { ...g, good: false, advice: 'fuori' }))
  assert.ok(!autoWants({ ...s, autoPerps: ['NVDAUSDT'] }, g)); assert.ok(!autoWants({ ...s, autoPerps: [] }, g)); assert.ok(!autoWants({ ...s, autoKinds: ['retest'] }, g)); assert.ok(!autoWants({ ...s, autoGrade: 'A' }, g))
  assert.deepEqual(cleanLiqSettings({ autoPerps: ['x y', 'BTCUSDT'], autoKinds: ['sweep', 'boh'], autoMax: 0 }).autoPerps, ['BTCUSDT'])
})
await test('limite del giorno e pausa: niente entrate, un avviso solo; a mano resta un avviso', async () => {
  const big = { ...closed(1, -3), ...closed(2, -2.2, 200) }
  await setup({ metas: big }); assert.match((await go(sg())).why, /limite di perdita/); await go(sg({ kind: 'falso' })); await autoTick(); assert.equal(opens().length, 0); assert.equal(notes.length, 1); assert.match(notes[0].title, /fermato dai limiti/)
  const m = await openTrade({ symbol: 'NVDAUSDT', side: 1, leverage: 10, margin: 20, stop: 9900, target: 10300 }); assert.ok(m.needConfirm && m.preview.warnings.some(w => w.code === 'giorno'))
  await setup({ metas: { ...closed(1, -1), ...closed(2, -1, 20) } }); assert.match((await go(sg())).why, /pausa/); assert.equal(opens().length, 0)
  clock += 16 * 60000; assert.equal((await go(sg())).result, 'aperto')
})
await test('pausa: solo perdite oltre 0,25R; i pareggi non contano; un guadagno azzera; il giorno conta tutto', () => {
  const s = cleanLiqSettings(), now = 1_800_000_000_000, st = (...R) => dayStats(R.map((r, i) => ({ status: 'closed', R: r, pnl: r * 8, closedAt: now - (i + 1) * 60000 })), s, now)
  assert.ok(st(-1, -0.5).pauseUntil); assert.ok(!st(-1, -0.2).pauseUntil); assert.ok(st(-1, -0.1, 0.05, -1).pauseUntil); assert.ok(!st(-1, 1.2, -1).pauseUntil); assert.ok(Math.abs(st(-1, -0.2).pnl + 9.6) < 1e-9)
})
await test('capitale mai oltre il saldo vero, meno i fondi di Apertura USA solo se il suo Reale è acceso', async () => {
  await setup({ bx: { available: 500 } }); assert.equal((await go(sg())).result, 'aperto'); assert.ok(Math.abs((await D.listTrades())[0].risk - 2) < 0.1)
  const old = D.strategyState; D.strategyState = async () => ({ perps: new Set(), reserve: 400 }); await setup({ bx: { available: 500 } }); const i = await autoInfo(); assert.equal(i.capital, 100); assert.ok(Math.abs(i.dayLoss - 2) < 1e-9)
  await go(sg()); assert.ok((await D.listTrades())[0].risk < 0.45); await setup({ bx: { available: 390 } }); assert.match((await go(sg())).why, /nessun saldo/); D.strategyState = old
  await setup({ accounts: [{ mode: 'live', enabled: true, settings: { symbols: ['NVDA'] } }], minutes: 572 }); assert.match((await go(sg({ symbol: 'NVDAUSDT' }))).why, /riservato ad Apertura USA/); assert.equal(opens().length, 0)
})
await test('solo registra: nessun ordine, stessi filtri e limiti, risultato su candele da 1 minuto', async () => {
  await setup({ mode: 'record' }); const r = await go(sg()); assert.equal(r.result, 'registrato', r.why); assert.equal(ex.writes().length, 0); assert.equal(notes.length, 0); assert.match((await go(sg({ kind: 'falso' }))).why, /già una posizione/)
  const t0 = clock, path = i => (i <= 0 ? 10000 : i < 10 ? 10000 + i * 10 : 9800), bars = (_, from, to) => { const o = []; for (let t = Math.ceil(from / 60000) * 60000; t + 60000 <= to; t += 60000) { const a = path((t - t0) / 60000), b = path((t - t0) / 60000 + 1); o.push({ t, o: a, h: Math.max(a, b) + 2, l: Math.min(a, b) - 2, c: b }) } return o }
  A.minutes = async (...x) => bars(...x); clock += 5 * 60000; await autoTick(); let h = await autoHistory(); assert.equal(h.sims[0].status, 'open'); assert.ok(h.sims[0].stop > 10000)
  clock += 20 * 60000; await autoTick(); h = await autoHistory(); assert.equal(h.sims[0].status, 'closed'); assert.ok(h.sims[0].R > 0 && h.simStats.closed === 1, JSON.stringify(h.sims[0])); assert.equal((await autoInfo()).sims.closed, 1); assert.equal(ex.writes().length, 0); assert.equal((await tradesView()).closed.length, 0)
})
await test('spegnere ferma solo le nuove entrate; Chiudi tutto chiude solo questa sezione', async () => {
  await setup(); ex.positions.push({ positionId: '1', symbol: 'ETHUSDT', side: 1, qty: 1, entry: 100, leverage: 5, marginMode: 'ISOLATION', ctime: 1 })
  await go(sg()); const a = (await D.listTrades())[0]; await setAuto('off'); assert.equal(await go(sg({ symbol: 'NVDAUSDT' })), null); await guard(); assert.equal((await D.getMeta(`liq:tr:${a.id}`)).status, 'open')
  await setAuto('real', true); clock += 1000; await go(sg({ symbol: 'NVDAUSDT' })); await setHand(a.id, true); assert.equal((await tradesView()).open.length, 2)
  const r = await closeAll(); assert.deepEqual([r.closed, r.failed.length], [2, 0]); assert.deepEqual(ex.positions.map(p => p.symbol), ['ETHUSDT']); assert.equal((await getAuto()).mode, 'real')
  const l = (await tradesView()).closed; assert.equal(l.filter(t => t.auto).length, 2); assert.equal(l.filter(t => t.handled).length, 1)
})
await test('ordine rifiutato: nessun secondo tentativo, motivo registrato', async () => {
  await setup({ bx: { noApi: ['BTCUSDT'] } }); const s = sg(), r = await go(s); assert.equal(r.result, 'saltato'); assert.match(r.why, /rifiutato/); assert.equal(await autoSignal(s), null); assert.equal(opens().length, 1)
})
for (const [s, x] of results) console.log(`${s.padEnd(7)} ${x}`)
const bad = results.filter(r => r[0] !== 'OK').length
console.log(`\n${results.length - bad} prove superate${bad ? `, ${bad} fallite` : ''}`)
process.exit(bad ? 1 : 0)
