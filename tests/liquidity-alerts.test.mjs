// Prove delle notifiche per titolo. Database finto. node tests/liquidity-alerts.test.mjs
import assert from 'node:assert/strict'
import { fakeDb } from './fakes.mjs'
import { __setDb, getMeta } from '../server/db.js'
import { setAlerts, getWatch, setWatch, notices } from '../server/liquidity.js'
import { cleanWatch, wantsSignal, muteWhy } from '../shared/liquidity.js'
const sg = { kind: 'sweep', grade: 'A', good: true }, man = [{ id: 'm1', at: 5, type: 'level', p: 393.54 }]
const seed = () => __setDb(fakeDb({ wt_meta: [{ key: 'liq:list', value: { v: 1 } }, { key: 'liq:watch', value: { BTCUSDT: cleanWatch({}), TSLAUSDT: cleanWatch({ manual: man, minGrade: 'A', closed: true }) } }] }).client)
seed()
await setAlerts({ TSLAUSDT: false })
let w = await getWatch()
assert.equal(wantsSignal(w.TSLAUSDT, sg), false); assert.equal(wantsSignal(w.BTCUSDT, sg), true) // solo quel titolo
assert.deepEqual([w.TSLAUSDT.manual, w.TSLAUSDT.minGrade, w.TSLAUSDT.closed], [man, 'A', true]) // disegni e filtri restano
await setAlerts({ TSLAUSDT: true }); w = await getWatch(); assert.equal(wantsSignal(w.TSLAUSDT, sg), true)
await setAlerts({ BTCUSDT: false, TSLAUSDT: false, ETHUSDT: true }); w = await getWatch()
assert.deepEqual(Object.keys(w), ['BTCUSDT', 'TSLAUSDT']); assert.ok(Object.values(w).every(x => !x.alerts)) // più titoli insieme; i non seguiti non si aggiungono
const was = JSON.stringify(await getMeta('liq:watch'))
for (const x of [null, {}, { BTCUSDT: 'sì' }]) await assert.rejects(setAlerts(x), /Nessun titolo/)
assert.equal(JSON.stringify(await getMeta('liq:watch')), was)
// motivi: gli stessi per l'invio e per la pagina
const W = cleanWatch({}), c = { kind: 'retest', grade: 'C', good: false }
assert.deepEqual(muteWhy(W, sg), []); assert.deepEqual(muteWhy(W, c), ['voto']); assert.deepEqual(muteWhy(W, sg, true), ['chiusa'])
assert.deepEqual(muteWhy({ ...W, minGrade: 'C' }, c), []); assert.deepEqual(muteWhy({ ...W, minGrade: 'C', onlyGood: true }, c), ['rr'])
assert.deepEqual(muteWhy({ ...W, alerts: false, kinds: ['sweep'] }, c, true), ['off', 'chiusa', 'tipo', 'voto']); assert.deepEqual(muteWhy(null, sg), ['off'])
// una scelta cambiata non tocca le altre né i disegni; conto degli ultimi 7 giorni solo di quel titolo
const day = 86400000, S = (s, ago, grade) => { const at = Date.now() - ago * day, id = `${at}:${s}:sweep`; return { key: 'liq:sig:' + id, value: { id, symbol: s, tf: '5m', t: at - 300000, at, kind: 'sweep', grade, good: true, outcome: 'stop' } } }
__setDb(fakeDb({ wt_meta: [{ key: 'pairs', value: { at: Date.now(), list: ['BTCUSDT', 'TSLAUSDT'].map(symbol => ({ symbol, api: true })) } }, { key: 'liq:list', value: { v: 1 } }, { key: 'liq:watch', value: { TSLAUSDT: cleanWatch({ manual: man, closed: true }) } }, S('BTCUSDT', 1, 'C'), S('BTCUSDT', 3, 'A'), S('BTCUSDT', 9, 'A'), S('TSLAUSDT', 1, 'B')] }).client)
await setWatch('TSLAUSDT', { minGrade: 'C' }); w = await getWatch(); assert.deepEqual([w.TSLAUSDT.manual, w.TSLAUSDT.minGrade, w.TSLAUSDT.closed, w.TSLAUSDT.alerts], [man, 'C', true, true])
assert.deepEqual((await notices('BTCUSDT')).rows.map(x => x.grade), ['C', 'A'])
console.log('notifiche per titolo: ok'); process.exit(0)
