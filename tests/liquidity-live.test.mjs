// Prove del prezzo in tempo reale (src/lib/liveFeed.js) e del campo «solo BTC a 5 minuti», con flusso, orologio e database finti.
// node tests/liquidity-live.test.mjs
import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { createFeed, mergeBars, countdown, M5 } from '../src/lib/liveFeed.js'
import { fakeDb } from './fakes.mjs'
import { __setDb } from '../server/db.js'
import { getWatch, setWatch, listSignals, signalHistory, signalPayload } from '../server/liquidity.js'
import { D, preview } from '../server/liquidity-orders.js'
import { autoHistory } from '../server/liquidity-auto.js'
import { cleanWatch, inScope, upnlOf } from '../shared/liquidity.js'

const results = [], test = async (n, fn) => { try { await fn(); results.push(['OK', n]) } catch (e) { results.push(['ERRORE', `${n} · ${e.stack.split('\n').slice(0, 4).join(' ')}`]) } }
const T0 = 1_800_000_000_000, SKEW = 700
let socks, polls, answer, doc
class Sock { constructor(u) { this.url = u; this.sent = []; this.readyState = 0; socks.push(this) } send(x) { this.sent.push(JSON.parse(x)) } close() { this.readyState = 3; this.onclose?.() } open() { this.readyState = 1; this.onopen() } fail() { this.readyState = 3; this.onclose?.() }
  msg(c, x = {}, ts = Date.now() + SKEW) { this.onmessage({ data: JSON.stringify({ ch: 'market_kline_5min', symbol: 'BTCUSDT', ts, data: { o: '100', h: '110', l: '90', b: '5', c: String(c), ...x } }) }) } }
const setup = () => { mock.timers.reset(); mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: T0 }); socks = []; polls = 0; answer = async () => ({ price: 105, at: Date.now() }); const l = []; doc = { hidden: false, addEventListener: (_, f) => l.push(f), set(h) { this.hidden = h; l.forEach(f => f()) } }; return createFeed({ Socket: Sock, fetchPrice: () => { polls++; return answer() }, doc }) }
const run = async s => { for (let i = 0; i < s; i++) { mock.timers.tick(1000); for (let k = 0; k < 8; k++) await null } }

await test('un solo flusso, iscritto alla candela da 5 minuti di BTC; nessuna richiesta al server finché funziona', async () => {
  const f = setup(), got = []; f.subscribe(s => got.push(s)); const off = f.subscribe(() => {}); assert.equal(socks.length, 1); socks[0].open(); assert.deepEqual(socks[0].sent[0].args, [{ symbol: 'BTCUSDT', ch: 'market_kline_5min' }])
  for (let i = 0; i < 30; i++) { socks[0].msg(100 + i * 0.1); await run(1) }
  assert.equal(polls, 0); assert.equal(socks.length, 1); assert.ok(Math.abs(got.at(-1).price - 102.9) < 1e-9); assert.ok(!got.at(-1).stale && !got.at(-1).down); assert.ok(socks[0].sent.some(x => x.op === 'ping')); off()
})
await test('ora dell\'exchange e conto alla rovescia', async () => {
  const f = setup(); assert.equal(f.timed(), false); f.subscribe(() => {}); socks[0].open(); socks[0].msg(100, {}, Date.now() + 200); socks[0].msg(100); assert.equal(f.time() - Date.now(), SKEW); assert.ok(f.timed())
  assert.equal(countdown(M5 * 7), '5:00'); assert.equal(countdown(M5 * 7 + 1000), '4:59'); assert.equal(countdown(M5 * 8 - 1), '0:01'); assert.equal(countdown(M5 * 7 + 78000), '3:42')
})
await test('flusso caduto: prezzo dal server ogni pochi secondi, ricollegamento da solo con attese crescenti, poi il server non si chiede più', async () => {
  const f = setup(); let s; f.subscribe(x => { s = x }); socks[0].open(); socks[0].msg(100); socks[0].fail()
  await run(14); assert.ok(polls >= 2 && polls <= 5, `letture ${polls}`); assert.equal(s.price, 105); assert.ok(s.down); assert.equal(s.bar.o, 100); assert.ok(socks.length >= 2)
  for (const x of socks.slice(1)) if (x.readyState === 0) x.fail()
  await run(60); const n = socks.length; assert.ok(n < 12, `tentativi ${n}`)
  const w = socks.at(-1); w.readyState === 0 ? w.open() : null; w.msg(120); assert.equal(s.price, 120); assert.ok(!s.down); const p = polls; for (let i = 0; i < 10; i++) { w.msg(120 + i); await run(1) } assert.equal(polls, p)
})
await test('flusso aperto ma muto: si chiude e si riapre', async () => { const f = setup(); f.subscribe(() => {}); socks[0].open(); socks[0].msg(100); await run(20); assert.ok(socks.length >= 2); assert.equal(socks[0].readyState, 3) })
await test('prezzo fermo: segnalato senza dati nuovi, con il prezzo sempre identico e anche se non arriva mai niente', async () => {
  let f = setup(), s; f.subscribe(x => { s = x }); answer = async () => { throw new Error('giù') }; socks[0].open(); socks[0].msg(100); await run(15); assert.ok(!f.snapshot().stale); await run(10); assert.ok(s.stale && s.age >= 20000)
  f = setup(); f.subscribe(x => { s = x }); socks[0].open(); for (let i = 0; i < 65; i++) { socks[0].msg(100); await run(1) } assert.ok(s.stale, 'identico'); socks[0].msg(101); assert.ok(!s.stale)
  f = setup(); s = null; f.subscribe(x => { s = x }); answer = async () => { throw new Error('giù') }; await run(25); assert.ok(s.stale); assert.equal(s.price, null)
})
await test('pagina nascosta o nessuno che guarda: tutto fermo; di nuovo visibile riparte senza falsi allarmi', async () => {
  const f = setup(), off = f.subscribe(() => {}); socks[0].open(); socks[0].msg(100); doc.set(true); assert.ok(!f.running()); assert.equal(socks[0].readyState, 3); await run(300); assert.equal(socks.length, 1); assert.equal(polls, 0)
  doc.set(false); assert.equal(socks.length, 2); assert.ok(f.running() && !f.snapshot().stale); off(); assert.ok(!f.running()); await run(30); assert.equal(socks.length, 2)
})
await test('candele: in corso aggiornata, nuova aggiunta una volta, chiusa mai riaperta, ultimo messaggio in ritardo sulla candela giusta', async () => {
  const f = setup(), t = Math.floor(T0 / M5) * M5; f.subscribe(() => {}); socks[0].open(); socks[0].msg(100, {}, t + 299900); socks[0].msg(100, {}, t + 300200); assert.equal(f.snapshot().bar.t, t)
  socks[0].msg(101, { o: '100', h: '101', l: '100' }, t + 301000); assert.equal(f.snapshot().bar.t, t + M5); socks[0].msg(50, {}, t + 1000); assert.equal(f.snapshot().price, 101)
  const B = [{ t: t - M5, o: 1, h: 2, l: 1, c: 2, v: 1 }, { t, o: 100, h: 104, l: 95, c: 99, v: 9 }], L = { t, o: 100, h: 103, l: 94, c: 102, v: 8 }
  assert.deepEqual(mergeBars(B, L).at(-1), { t, o: 100, h: 104, l: 94, c: 102, v: 9 }); assert.equal(mergeBars(B, { ...L, t: t + M5 }).length, 3); assert.equal(mergeBars(B, { ...L, t: t - M5 }), B); assert.equal(B[1].c, 99)
  assert.equal(mergeBars(B, { t, o: 98, h: 98, l: 98, c: 98, v: 0, part: true }).at(-1).o, 100)
})
await test('solo BTC a 5 minuti: sorveglianza, storico, automatico e ordini; il resto salvato non si tocca', async () => {
  mock.timers.reset(); const mk = (symbol, tf, i) => ({ key: `liq:sig:${T0 + i}:${symbol}:sweep`, value: { id: `${T0 + i}:${symbol}:sweep`, symbol, tf, kind: 'sweep', side: 1, grade: 'A', at: T0 + i, t: T0 + i - M5, outcome: 'stop', R: -1 } })
  const nv = { ...cleanWatch({ minGrade: 'A' }), tf: '15m' }, db = fakeDb({ wt_meta: [{ key: 'liq:watch', value: { NVDAUSDT: nv, BTCUSDT: { ...cleanWatch({ minGrade: 'B' }), tf: '15m' } } }, mk('BTCUSDT', '5m', 1), mk('BTCUSDT', '15m', 2), mk('NVDAUSDT', '5m', 3), ...['BTCUSDT', 'NVDAUSDT'].map((perp, i) => ({ key: `liq:sim:${i}:${perp}`, value: { id: `${i}`, perp, status: 'closed', R: 1, pnl: 8 } }))] })
  __setDb(db.client); const w = await getWatch(); assert.deepEqual(Object.keys(w), ['BTCUSDT']); assert.equal(w.BTCUSDT.tf, '5m'); assert.equal(w.BTCUSDT.minGrade, 'B')
  await setWatch({ minGrade: 'C' }); const row = db.tables.wt_meta.find(r => r.key === 'liq:watch').value; assert.deepEqual(row.NVDAUSDT, nv); assert.equal(row.BTCUSDT.minGrade, 'C')
  assert.equal((await listSignals(60)).length, 1); assert.equal((await signalHistory()).length, 1); assert.equal(db.tables.wt_meta.filter(r => r.key.startsWith('liq:sig')).length, 3); assert.equal((await autoHistory()).simStats.closed, 1)
  assert.ok(inScope({ symbol: 'BTCUSDT' }) && !inScope({ symbol: 'BTCUSDT', tf: '15m' })); assert.equal(D.only, 'BTCUSDT'); await assert.rejects(preview({ symbol: 'NVDAUSDT', side: 1 }), /solo su BTC/)
})
await test('profitto della posizione: long e short, commissioni comprese', () => { assert.ok(Math.abs(upnlOf({ side: 1, entry: 100, qty: 2 }, 101) - (2 - 2 * 201 * 0.0006)) < 1e-9); assert.ok(upnlOf({ side: -1, entry: 100, qty: 2 }, 101) < -2); assert.equal(upnlOf({ side: 1, entry: 100, qty: 2 }, null), null) })
for (const [s, x] of results) console.log(`${s.padEnd(7)} ${x}`)
const bad = results.filter(r => r[0] !== 'OK').length
console.log(`\n${results.length - bad} prove superate${bad ? `, ${bad} fallite` : ''}`)
process.exit(bad ? 1 : 0)
