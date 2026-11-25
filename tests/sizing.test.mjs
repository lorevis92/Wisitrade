// Prove della dimensione dei trade nel Reale con il capitale dedicato (node tests/sizing.test.mjs).
// Funzioni vere (server/strategy.js, server/live.js) su un Bitunix finto e un database in memoria. Il saldo libero del finto
// scende con il margine di ogni posizione aperta, come sull'exchange vero. Nessuna chiamata vera.
import assert from 'node:assert/strict'
import { nyTs } from '../shared/time.js'
import { STRATEGY_SYMBOLS, settingsFor, sizing } from '../shared/opening.js'
import { simulationSteps } from '../shared/engine.js'
import { fakeDb, fakeBitunix } from './fakes.mjs'

const DAY = '2026-11-24'
const T = (min, sec = 0) => nyTs(DAY, 0) + min * 60000 + sec * 1000
const results = []
const test = async (name, fn) => { try { await fn(); results.push(['OK', name]) } catch (e) { results.push(['ERRORE', `${name} · ${e.stack?.split('\n').slice(0, 3).join(' ')}`]) } }

process.env.LIVE_TRADING = 'on'; process.env.BITUNIX_API_KEY = 'finta'; process.env.BITUNIX_SECRET_KEY = 'finta'
const { __setDb } = await import('../server/db.js')
const { entryEnv, accountGate, openSignal } = await import('../server/strategy.js')

const SYMS = ['AAPL', 'NVDA', 'AMD', 'MU', 'TSM', 'ARM', 'INTC', 'META', 'AMZN', 'TSLA']
const PRICES = Object.fromEntries([...SYMS, 'QQQ'].map(x => [`${x}USDT`, 100]))
const pair = symbol => ({ symbol, basePrecision: 3, minQty: 0.001, quotePrecision: 2, maxLeverage: 50, api: true })
const prepRow = symbol => ({ day: DAY, symbol, data: { ok: true, unit: 2, levels: [], slotVol: {} }, created_at: 0 })

// capitale dedicato 50, margine 10%, leva 5x, max 10 posizioni (come il Reale di Lorenzo); equity = saldo totale del conto
function setup({ equity, dedicated = 50, maxPos = 10, symbols = SYMS }) {
  const ex = fakeBitunix({ prices: { ...PRICES }, available: equity })
  let clock = T(571, 5)
  ex.clock = () => clock
  globalThis.fetch = ex.fetch
  Date.now = () => clock
  const lim = Object.fromEntries(STRATEGY_SYMBOLS.map(x => [x, { available: true, maxLev: 50, tiers: null, fundingH: 8 }]))
  const settings = { symbols, capitalMode: 'dedicated', capitalDedicated: dedicated, maxPos, leverage: 5, marginPct: 10, movePct: 1, room: 0, maxDayLoss: 0, brakePct: 0 }
  const D = fakeDb({
    wt_accounts: [{ mode: 'live', enabled: true, balance: 0, start_balance: 0, updated_at: 0, settings }],
    wt_prep: symbols.map(prepRow),
    wt_meta: [
      { key: 'pairs', value: { at: clock, list: Object.keys(PRICES).map(pair) } },
      { key: 'capital:live', value: { set: dedicated, start: dedicated, startAt: 0, current: dedicated, lossRef: dedicated, trades: 0, history: [] } },
      { key: 'bitunix:limits', value: { at: clock, data: lim } },
    ],
    wt_positions: [],
  })
  __setDb(D.client)
  return { ex, D, tick: () => { clock += 3000 } }
}

// un segnale = un controllo a sé (saldo riletto ogni volta), come quando i segnali arrivano in secondi diversi
async function openOne(D, sym, price = 100) {
  const row = D.tables.wt_accounts[0]
  const acc = { ...row, s: settingsFor('live', row.settings) }
  const ctx = { today: DAY, nowMin: 571, notes: [], accounts: { live: row }, braked: {}, mindex: null }
  const env = await entryEnv(ctx)
  const dayPos = D.tables.wt_positions.filter(p => p.mode === 'live' && p.day === DAY)
  const skips = []
  const realSkip = env.skip
  env.skip = (mode, s, why, ev) => { skips.push(why); return realSkip(mode, s, why, ev) }
  const gate = await accountGate(env, ctx, acc, dayPos)
  if (!gate) return { r: null, skips }
  const sig = { k: { t: T(570), min: 570, o: price, h: price, l: price, c: price, v: 1 }, side: 1, entry: price, open: price / 1.0125, R: null }
  const r = await openSignal(env, ctx, gate, dayPos, { sym, sig, prep: { ok: true, unit: 2, levels: [] }, price, timing: { src: 'minuto', signalAt: Date.now() } })
  await env.save()
  return { r, skips }
}
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol

const realFetch = globalThis.fetch, realNow = Date.now
try {
  await test('10 posizioni con poco saldo in più del capitale dedicato: tutte con margine 5 e posizione 25 USDT', async () => {
    // conto da 58,94 USDT (come Bitget il 24/11), capitale dedicato 50
    const { ex, D, tick } = setup({ equity: 58.94 })
    for (const sym of SYMS) { const { r, skips } = await openOne(D, sym); assert.ok(r, `${sym} non aperto: ${skips.join(', ')}`); tick() }
    const pos = D.tables.wt_positions
    assert.equal(pos.length, 10)
    for (const p of pos) {
      assert.equal(p.capital, 50, `${p.symbol} capitale ${p.capital}`)
      assert.ok(near(p.margin, 5), `${p.symbol} margine ${p.margin}`)
      assert.ok(near(p.qty * p.entry, 25, 0.2), `${p.symbol} posizione ${p.qty * p.entry}`)
    }
    assert.equal(ex.positions.length, 10)
  })

  await test('saldo totale sotto il capitale dedicato: si usa il saldo totale, la stessa cifra per ogni trade', async () => {
    const { D, tick } = setup({ equity: 40 })
    for (const sym of SYMS.slice(0, 5)) { const { r, skips } = await openOne(D, sym); assert.ok(r, `${sym}: ${skips.join(', ')}`); tick() }
    for (const p of D.tables.wt_positions) { assert.equal(p.capital, 40); assert.ok(near(p.margin, 4)) }
  })

  await test('protezione: se il saldo libero non basta per il margine del trade, il trade si salta (non si rimpicciolisce)', async () => {
    // equity 52, fino a 11 posizioni: dopo 10 posizioni da 5 il saldo libero è circa 2, sotto il margine 5
    const syms = [...SYMS, 'QQQ']
    const { D, tick } = setup({ equity: 52, maxPos: 11, symbols: syms })
    for (const sym of SYMS) { const { r, skips } = await openOne(D, sym); assert.ok(r, `${sym}: ${skips.join(', ')}`); tick() }
    assert.ok(D.tables.wt_positions.every(p => near(p.margin, 5)))
    const { r, skips } = await openOne(D, 'QQQ')
    assert.equal(r, null)
    assert.ok(skips.some(w => /saldo disponibile .* insufficiente/.test(w)), skips.join(', '))
  })

  await test('Prova e Simulazione: la base è il saldo (cambia solo alla chiusura dei trade), non il saldo libero', async () => {
    const s = { capitalMode: 'dedicated', capitalDedicated: 50, marginPct: 10, leverage: 5 }
    assert.deepEqual(sizing(s, 58.94, 50), { capital: 50, margin: 5, notional: 25 })
    assert.deepEqual(sizing(s, 40, 50), { capital: 40, margin: 4, notional: 20 })
    assert.ok(/sizing\(s, balance\)/.test(String(simulationSteps))) // Simulazione: saldo della simulazione
  })
} finally {
  globalThis.fetch = realFetch
  Date.now = realNow
}

for (const [r, n] of results) console.log(r.padEnd(7), n)
const bad = results.filter(r => r[0] !== 'OK').length
console.log(`\n${results.length - bad} prove superate${bad ? `, ${bad} fallite` : ''}`)
if (bad) process.exit(1)
