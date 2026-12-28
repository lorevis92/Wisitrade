// Prove degli ordini della sezione Liquidità (server/liquidity-orders.js) con Bitunix e database finti: nessun ordine vero.
// node tests/liquidity-orders.test.mjs
import assert from 'node:assert/strict'
import { fakeDb, fakeBitunix } from './fakes.mjs'
import { __setDb, setMeta } from '../server/db.js'
import { D, preview, openTrade, closeTrade, moveTrade, guard, tradesView } from '../server/liquidity-orders.js'
import { strategySymbols } from '../server/strategy.js'

process.env.BITUNIX_API_KEY = 'finta'; process.env.BITUNIX_SECRET_KEY = 'finta'; process.env.LIVE_TRADING = 'on'
// orologio del limite di richieste accelerato (l'exchange è finto: non serve aspettare)
const realPerf = performance.now.bind(performance); let skew = 0; performance.now = () => realPerf() + (skew += 200)
const pair = (symbol, x = {}) => ({ symbol, maxLeverage: 100, basePrecision: 3, minQty: 0.001, quotePrecision: 2, api: true, ...x })
let ex, db, notes
async function setup(o = {}, { metas = {}, accounts = [], minutes = 700, context = true } = {}) {
  D.only = null // qui si provano le protezioni anche su altri titoli finti
  ex = fakeBitunix({ prices: { BTCUSDT: 100, NVDAUSDT: 100, NOAPIUSDT: 100 }, ...o })
  db = fakeDb({ wt_meta: [{ key: 'pairs', value: { at: Date.now(), list: [pair('BTCUSDT'), pair('NVDAUSDT'), pair('NOAPIUSDT', { api: false })] } }, ...Object.entries({ 'liq:settings': { exitOn: false }, ...metas }).map(([key, value]) => ({ key, value }))], wt_accounts: accounts, wt_positions: [], wt_subs: [] })
  __setDb(db.client); globalThis.fetch = ex.fetch; notes = []
  D.wait = async () => {}; D.notify = async p => { notes.push(p) }; D.nyInfo = () => ({ date: '2026-12-22', minutes, isWeekday: true })
  D.context = async () => (context ? { atr: 1, zones: [{ side: 1, lo: 103, hi: 103.2, w: 3, kinds: ['uguali'], names: ['massimi uguali'] }, { side: -1, lo: 98.8, hi: 99, w: 3, kinds: ['uguali'], names: ['minimi uguali'] }] } : null)
}
const base = { symbol: 'BTCUSDT', side: 1, leverage: 10, margin: 50, stop: 99, target: 104 }
const opens = () => ex.calls.filter(c => c.body.tradeSide === 'OPEN')
const trades = () => db.tables.wt_meta.filter(r => r.key.startsWith('liq:tr:')).map(r => r.value)
const results = []
const test = async (name, fn) => { try { await fn(); results.push(['OK', name]) } catch (e) { results.push(['ERRORE', `${name} · ${e.stack.split('\n').slice(0, 4).join(' ')}`]) } }

await test('anteprima: stop e target dell\'app per il lato scelto, numeri coerenti, margine consigliato = 0,4%', async () => {
  await setup()
  const p = await preview({ symbol: 'BTCUSDT', side: 1, leverage: 10 })
  assert.ok(p.stop < 98.8 && p.target < 103 && p.target > 102.5); assert.ok(Math.abs(p.loss - 8) < 0.2, p.loss); assert.equal(p.warnings.length, 0); assert.ok(p.liq < p.stop); assert.ok(p.rr > 1.5 && p.gain > 0 && p.fees > 0)
  const s = await preview({ symbol: 'BTCUSDT', side: -1, leverage: 10 }); assert.ok(s.stop > 103.2 && s.target < 100 && s.target > 99)
  assert.equal(ex.writes().length, 0)
})
await test('apertura: isolato, stop e target dentro l\'ordine e verificati, prefisso wl', async () => {
  await setup(); const { trade } = await openTrade(base)
  const o = opens(); assert.equal(o.length, 1); assert.equal(o[0].body.slPrice, '99'); assert.equal(o[0].body.tpPrice, '104'); assert.ok(o[0].body.clientId.startsWith('wl'))
  assert.equal(ex.settings.BTCUSDT.marginMode, 'ISOLATION'); assert.equal(ex.settings.BTCUSDT.leverage, 10); assert.equal(trade.status, 'open'); assert.equal(trade.slCheck.tp, 104)
  assert.deepEqual(db.tables.wt_meta.find(r => r.key === 'liq:pos').value, [trade.positionId]); assert.ok(!db.tables.wt_meta.some(r => r.key.startsWith('liq:claim')))
})
await test('doppio tocco: una sola posizione; e una sola posizione per titolo', async () => {
  await setup(); const r = await Promise.allSettled([openTrade(base), openTrade(base)])
  assert.equal(opens().length, 1); assert.equal(r.filter(x => x.status === 'fulfilled').length, 1)
  await assert.rejects(openTrade(base), /già una posizione/); assert.equal(opens().length, 1)
})
await test('posizione o ordine già sul titolo (tuo o di Apertura USA): niente ordine, niente leva', async () => {
  await setup(); ex.positions.push({ positionId: '1', symbol: 'BTCUSDT', side: -1, qty: 1, entry: 100, leverage: 5, marginMode: 'CROSS', ctime: 1 })
  await assert.rejects(openTrade(base), /già una posizione/); assert.equal(ex.writes().length, 0)
  await setup(); ex.orders.push({ orderId: '9', symbol: 'BTCUSDT', clientId: 'wt1' }); await assert.rejects(openTrade(base), /già un ordine/); assert.equal(ex.writes().length, 0)
})
await test('rischio oltre lo 0,4%: seconda conferma, poi si procede', async () => {
  await setup(); const big = { ...base, margin: 90, stop: 98 }
  const r = await openTrade(big); assert.ok(r.needConfirm); assert.ok(r.preview.warnings.some(w => w.code === 'rischio')); assert.equal(opens().length, 0)
  const ok = await openTrade({ ...big, ack: r.preview.warnings.map(w => w.code) }); assert.equal(ok.trade.status, 'open')
})
const lost = (i, pnl, reason = 'stop', ago = 5) => ({ [`liq:tr:170000000000${i}`]: { id: `170000000000${i}`, perp: 'ETHUSDT', status: 'closed', reason, pnl, closedAt: Date.now() - ago * 60000 + i, final: true } })
await test('perdita del giorno e pausa dopo due stop: avvisi; con l\'opzione accesa il giorno blocca', async () => {
  const metas = { ...lost(1, -25), ...lost(2, -20) }
  await setup({}, { metas }); const r = await openTrade(base); const codes = r.preview.warnings.map(w => w.code)
  assert.ok(codes.includes('giorno') && codes.includes('pausa')); assert.equal((await openTrade({ ...base, ack: codes })).trade.status, 'open')
  await setup({}, { metas: { ...metas, 'liq:settings': { dayBlock: true, exitOn: false } } }); await assert.rejects(openTrade({ ...base, ack: codes }), /blocco è acceso/); assert.equal(opens().length, 0)
  await setup({}, { metas: { ...lost(1, -3), ...lost(2, 4, 'target') } }); assert.ok(!(await preview(base)).warnings.some(w => w.code === 'pausa'))
})
await test('contro il suggerimento: seconda conferma, non un blocco', async () => {
  const id = `${Date.now()}:BTCUSDT:sweep`, sg = { id, symbol: 'BTCUSDT', kind: 'sweep', side: -1, grade: 'A', advice: 'short', reason: 'x', stop: 101, targets: [{ p: 97, why: 'y' }], rr: 2, t: Date.now() - 300000, at: Date.now() }
  await setup({}, { metas: { [`liq:sig:${id}`]: sg } }); const r = await openTrade({ ...base, sigId: id }); assert.deepEqual(r.preview.warnings.map(w => w.code), ['contro'])
  assert.equal((await openTrade({ ...base, sigId: id, ack: ['contro'] })).trade.side, 1)
  const p = await preview({ symbol: 'BTCUSDT', side: -1, leverage: 10, sigId: id }); assert.equal(p.stop, 101); assert.equal(p.target, 97); assert.equal(p.warnings.length, 0)
})
await test('segnale finito (prezzo, candele, esito salvato o scaduto): non si propone più, stop e target sul prezzo attuale', async () => {
  const mk = x => { const id = `${Date.now()}:BTCUSDT:sweep`; return { id, symbol: 'BTCUSDT', kind: 'sweep', side: 1, grade: 'A', advice: 'long', reason: 'x', entry: 100, stop: 99, targets: [{ p: 104, why: 'y' }], rr: 2, t: Date.now() - 600000, at: Date.now() - 300000, ...x } }
  const see = async (x, side, bars) => { const sg = mk(x); await setup({}, { metas: { [`liq:sig:${sg.id}`]: sg } }); if (bars) { const c = D.context; D.context = async () => ({ ...(await c()), bars }) } return preview({ symbol: 'BTCUSDT', side, leverage: 10, sigId: sg.id }) }
  const alive = await see({}, 1); assert.equal(alive.sigEnd, null); assert.equal(alive.stop, 99); assert.equal(alive.sig.kind, 'sweep')
  for (const [name, end, x, bars] of [['target già passato', 'target', { targets: [{ p: 99.9, why: 'y' }] }], ['stop già passato', 'stop', { stop: 100.5, targets: [{ p: 104, why: 'y' }] }], ['esito salvato', 'target', { outcome: 'target' }],
    ['candela che ha toccato lo stop', 'stop', {}, [{ t: Date.now() - 300000, o: 100, h: 100.5, l: 98.5, c: 100 }]], ['scaduto', 'scaduto', { t: Date.now() - 49 * 3600000, at: Date.now() - 49 * 3600000 }]]) for (const side of [1, -1]) {
    const p = await see(x, side, bars); assert.equal(p.sigEnd, end, name); assert.equal(p.sigId, null, name); assert.equal(p.sig, null, name); assert.ok(!p.warnings.some(w => w.code === 'contro'), name)
    assert.ok(side * (p.price - p.stop) > 0 && side * (p.target - p.price) > 0 && !p.blocks.length, name); assert.notEqual(p.stopWhy, 'dal segnale', name)
  }
})
await test('prezzo mosso tra anteprima e conferma: numeri nuovi e altra conferma', async () => {
  await setup(); const r = await openTrade({ ...base, seenPrice: 99.5 }); assert.ok(r.needConfirm); assert.ok(r.preview.warnings.some(w => w.code === 'prezzo'))
})
await test('stop oltre la liquidazione, stop dal lato sbagliato, leva e margine oltre i limiti: mai', async () => {
  await setup(); await assert.rejects(openTrade({ ...base, leverage: 50, margin: 5, stop: 97 }), /liquidazione/); await assert.rejects(openTrade({ ...base, stop: 101 }), /Lo stop deve/)
  await assert.rejects(openTrade({ ...base, leverage: 150 }), /oltre il massimo/); await assert.rejects(openTrade({ ...base, margin: 5000 }), /saldo disponibile/); assert.equal(ex.writes().length, 0)
})
await test('titolo non operabile via API e LIVE_TRADING spento: nessun ordine', async () => {
  await setup(); await assert.rejects(openTrade({ ...base, symbol: 'NOAPIUSDT' }), /solo avvisi/)
  process.env.LIVE_TRADING = 'off'; await assert.rejects(openTrade(base), /disattivati/); assert.equal((await guard()).off, true); process.env.LIVE_TRADING = 'on'; assert.equal(ex.writes().length, 0)
})
await test('stop non attivo dopo l\'ordine: prima si rimette, se rifiutato si chiude subito e si avvisa', async () => {
  await setup({ attachSl: { BTCUSDT: false } }); assert.equal((await openTrade(base)).trade.status, 'open'); assert.ok(ex.tpsl.some(t => t.via === 'tpsl' && t.slPrice === 99 && t.tpPrice === 104))
  await setup({ attachSl: { BTCUSDT: false }, noTpsl: ['BTCUSDT'] }); await assert.rejects(openTrade(base), /chiusa subito/)
  assert.equal(ex.positions.length, 0); assert.equal(trades()[0].status, 'closed'); assert.equal(notes.length, 1); assert.deepEqual(db.tables.wt_meta.find(r => r.key === 'liq:pos').value, [])
})
await test('stop non leggibile: all\'apertura si chiude; nel controllo ogni minuto nessun doppione e avviso dopo 3 minuti', async () => {
  await setup({ tpslReadFails: ['BTCUSDT'] }); await assert.rejects(openTrade(base), /chiusa subito/); assert.equal(ex.positions.length, 0)
  const fails = []; await setup({ tpslReadFails: fails }); await openTrade(base); fails.push('BTCUSDT')
  for (let i = 0; i < 4; i++) await guard()
  assert.equal(ex.tpsl.length, 1); assert.equal(ex.positions.length, 1); assert.equal(notes.length, 1); assert.ok(notes[0].title.includes('non verificabile'))
})
await test('risposta dell\'ordine persa ma posizione nata: riconosciuta, nessun secondo ordine', async () => {
  await setup(); const f = ex.fetch; globalThis.fetch = async (u, i) => { const r = await f(u, i); if (String(u).endsWith('/trade/place_order')) throw new Error('timeout'); return r }
  assert.equal((await openTrade(base)).trade.status, 'open'); assert.equal(opens().length, 1)
})
await test('stop solo più vicino; target spostabile; stop e target restano sullo stesso ordine', async () => {
  await setup(); const { trade } = await openTrade(base)
  await assert.rejects(moveTrade(trade.id, { stop: 98.5 }), /solo avvicinare/); await assert.rejects(moveTrade(trade.id, { stop: 100.5 }), /oltre il prezzo/)
  const t = await moveTrade(trade.id, { stop: 99.5 }); assert.equal(t.stop, 99.5); assert.equal(ex.tpsl[0].slPrice, 99.5); assert.equal(ex.tpsl[0].tpPrice, 104)
  assert.equal((await moveTrade(trade.id, { target: 105 })).target, 105); assert.equal(ex.tpsl[0].slPrice, 99.5)
})
await test('chiudi subito: solo la posizione della sezione', async () => {
  await setup(); ex.positions.push({ positionId: '1', symbol: 'NVDAUSDT', side: 1, qty: 1, entry: 100, leverage: 5, marginMode: 'ISOLATION', ctime: 1 })
  const { trade } = await openTrade(base); const t = await closeTrade(trade.id); assert.equal(t.status, 'closed'); assert.equal(t.reason, 'chiusa da te'); assert.ok(t.pnl !== null && t.R !== null)
  assert.deepEqual(ex.positions.map(p => p.positionId), ['1']); await assert.rejects(closeTrade(trade.id), /già chiusa/)
})
await test('controllo ogni minuto: stop sparito → rimesso; posizione chiusa dallo stop → esito e notifica dopo due letture', async () => {
  await setup(); const { trade } = await openTrade(base); ex.tpsl.length = 0; await guard(); assert.equal(ex.tpsl.length, 1); assert.equal(ex.tpsl[0].slPrice, 99)
  const p = ex.positions.pop(); ex.history.push({ positionId: p.positionId, symbol: p.symbol, closePrice: '98.98', fee: '-0.6', funding: '0' })
  assert.equal((await guard()).closed, 0); assert.equal((await guard()).closed, 1); const t = trades().find(x => x.id === trade.id); assert.equal(t.reason, 'stop'); assert.ok(t.R < 0); assert.ok(notes.at(-1).title.includes('stop preso'))
  assert.equal((await tradesView()).closed.length, 1)
})
await test('Apertura USA non conta le posizioni di Liquidità; tra le 9:25 e le 10:00 i suoi titoli sono riservati a lei', async () => {
  await setup(); const { trade } = await openTrade({ ...base, symbol: 'NVDAUSDT' }); await setMeta('claim:live:2026-12-22:NVDA', { at: 1 })
  const a = { perpOf: s => `${s}USDT`, api: { openPositions: async () => ex.positions.map(p => ({ ...p })) } }
  assert.equal((await strategySymbols('live', '2026-12-22', a)).size, 0); await setMeta('liq:pos', []); assert.equal((await strategySymbols('live', '2026-12-22', a)).size, 1); assert.ok(trade)
  const accounts = [{ mode: 'live', enabled: true, settings: { symbols: ['NVDA'] } }]
  await setup({}, { accounts, minutes: 572 }); await assert.rejects(openTrade({ ...base, symbol: 'NVDAUSDT' }), /riservato ad Apertura USA/); assert.equal((await openTrade(base)).trade.status, 'open')
})
for (const [s, n] of results) console.log(`${s.padEnd(7)} ${n}`)
const bad = results.filter(r => r[0] !== 'OK').length
console.log(`\n${results.length - bad} prove superate${bad ? `, ${bad} fallite` : ''}`)
process.exit(bad ? 1 : 0)
