// Prove delle notifiche per titolo. Database finto. node tests/liquidity-alerts.test.mjs
import assert from 'node:assert/strict'
import { fakeDb } from './fakes.mjs'
import { __setDb, getMeta } from '../server/db.js'
import { setAlerts, getWatch } from '../server/liquidity.js'
import { cleanWatch, wantsSignal } from '../shared/liquidity.js'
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
console.log('notifiche per titolo: ok'); process.exit(0)
