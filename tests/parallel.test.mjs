// Prove degli ordini in parallelo del controllo veloce (node tests/parallel.test.mjs, docs/entrata-parallela.md).
// Percorso completo nel Reale con le funzioni vere (server/fast.js, fast-run.js, strategy.js, live.js) su un Bitunix finto
// e un database finto in memoria. Orologio virtuale: avanza solo con le pause del controllo veloce. Nessuna chiamata vera.
import assert from 'node:assert/strict'
import { runFast } from '../server/fast.js'
import { nyTs } from '../shared/time.js'
import { STRATEGY_SYMBOLS } from '../shared/opening.js'
import { fakeDb, fakeBitunix } from './fakes.mjs'

const DAY = '2026-11-10' // martedì, giorno di borsa
const T = (min, sec = 0) => nyTs(DAY, 0) + min * 60000 + sec * 1000
const results = []
const test = async (name, fn) => { try { await fn(); results.push(['OK', name]) } catch (e) { results.push(['ERRORE', `${name} · ${e.stack?.split('\n').slice(0, 3).join(' ')}`]) } }
const SYMS = ['AAPL', 'MSFT', 'AMZN', 'NVDA', 'TSLA', 'META']

process.env.LIVE_TRADING = 'on'; process.env.BITUNIX_API_KEY = 'finta'; process.env.BITUNIX_SECRET_KEY = 'finta'
// limite di richieste degli adattatori (performance.now + attese vere) neutralizzato: qui conta solo l'orologio virtuale
let pn = 0
performance.now = () => (pn += 5000)
const { __setDb } = await import('../server/db.js')
const { realFastDeps } = await import('../server/fast-run.js')

// Scenario: crossAt = secondi dopo le 9:30 in cui ogni titolo supera la soglia (+1,25%); slow = ordini d'apertura che
// restano in volo per N secondi (virtuali); fail = ordini d'apertura rifiutati dall'exchange.
async function scenario({ crossAt, maxPos = 10, available = 1000, manualMargin = 0, slow = {}, fail = [], calls = 1, maxRun = 25000, staleLoad = false, capital = 300, marginPct = 10 }) {
  let clock = T(569, 58)
  const realNow = Date.now, realFetch = globalThis.fetch
  Date.now = () => clock
  const prices = Object.fromEntries(SYMS.map(s => [`${s}USDT`, 100]))
  const ex = fakeBitunix({ prices, available })
  ex.clock = () => clock
  // posizione manuale su un altro titolo: occupa margine (saldo libero più basso) ma il saldo totale resta uguale
  if (manualMargin) ex.positions.push({ positionId: '777', symbol: 'GOOGLUSDT', side: 1, qty: manualMargin / 10, entry: 100, marginMode: 'ISOLATION', leverage: 10, ctime: T(500) })
  const waiters = []
  const wake = () => { for (const w of [...waiters]) if (clock >= w.at) { waiters.splice(waiters.indexOf(w), 1); w.go() } }
  const opensSent = [], opensDone = []
  ex.fetch = (orig => async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : {}
    if (url.includes('/trade/place_order') && body.tradeSide === 'OPEN') {
      const sym = body.symbol.replace('USDT', '')
      opensSent.push({ sym, at: clock })
      if (slow[sym]) await new Promise(go => { waiters.push({ at: clock + slow[sym] * 1000, go }); setTimeout(go, 8000) })
      if (fail.includes(sym)) { opensDone.push({ sym, at: clock, ok: false }); return new Response(JSON.stringify({ code: 30001, data: null, msg: 'Server busy' }), { status: 200 }) }
      const r = await orig(url, init)
      opensDone.push({ sym, at: clock, ok: true })
      return r
    }
    return orig(url, init)
  })(ex.fetch)
  globalThis.fetch = ex.fetch
  const lim = Object.fromEntries(STRATEGY_SYMBOLS.map(x => [x, { available: true, maxLev: 50, tiers: null, fundingH: 8 }]))
  const D = fakeDb({
    wt_accounts: [{ mode: 'live', enabled: true, balance: 0, start_balance: 0, updated_at: 0, settings: { symbols: SYMS, capitalMode: 'dedicated', capitalDedicated: capital, maxPos, leverage: 5, marginPct, movePct: 1.25, room: 0, maxDayLoss: 10, brakePct: 0, signalRank: 'list' } }],
    wt_prep: SYMS.map(symbol => ({ day: DAY, symbol, data: { ok: true, unit: 1, levels: [], slotVol: {} }, created_at: 0 })),
    wt_meta: [
      { key: 'pairs', value: { at: clock, list: SYMS.map(s => ({ symbol: `${s}USDT`, basePrecision: 2, minQty: 0.01, quotePrecision: 2, maxLeverage: 50 })) } },
      { key: 'capital:live', value: { set: capital, start: capital, startAt: 0, current: capital, lossRef: capital, trades: 0, history: [] } },
      { key: 'bitunix:limits', value: { at: clock, data: lim } },
    ],
    wt_positions: [],
  })
  __setDb(D.client)
  const tick = () => { const sec = (clock - T(570)) / 1000; for (const s of SYMS) prices[`${s}USDT`] = crossAt[s] != null && sec >= crossAt[s] ? 102 + Math.max(0, sec - crossAt[s]) * 0.01 : 100 }
  tick()
  const notes = []
  // lettura dello stato lenta: parte prima che un ordine salvi la posizione e arriva dopo (risposta vecchia)
  const base = realFastDeps()
  let loads = 0
  const loadState = staleLoad ? async d => { const snap = await base.loadState(d); loads++; clock += 5000; tick(); wake(); await new Promise(r => setTimeout(r, 100)); return snap } : base.loadState
  const mk = () => ({ ...base, loadState, now: () => clock, sleep: async ms => { clock += Math.max(ms, 1); tick(); wake(); await new Promise(r => setImmediate(r)) }, maxRun, notify: async n => { notes.push(...n) } })
  try {
    const logs = await Promise.all(Array.from({ length: calls }, () => runFast(mk())))
    const rows = D.tables.wt_positions.filter(p => p.mode === 'live')
    const sk = D.tables.wt_meta.find(m => m.key === `orbskip:${DAY}`)?.value?.live || {}
    const opens = ex.calls.filter(c => c.path.endsWith('/place_order') && c.body.tradeSide === 'OPEN')
    return { ex, D, rows, sk, opens, logs, notes, opensSent, opensDone }
  } finally {
    globalThis.fetch = realFetch
    Date.now = realNow
  }
}
const bySym = list => { const m = {}; for (const x of list) m[x] = (m[x] || 0) + 1; return m }

await test('segnali simultanei oltre il massimo: 6 titoli insieme con massimo 3 → esattamente 3 ordini, gli altri scartati per il limite', async () => {
  const r = await scenario({ crossAt: Object.fromEntries(SYMS.map(s => [s, 3])), maxPos: 3, slow: { AAPL: 3, MSFT: 3, AMZN: 3 } })
  assert.equal(r.opens.length, 3, JSON.stringify(r.logs[0].errors))
  assert.deepEqual(r.rows.map(p => p.symbol).sort(), ['AAPL', 'AMZN', 'MSFT'])
  // partiti in parallelo: tutti e tre inviati prima che il primo finisca
  const firstDone = Math.min(...r.opensDone.map(x => x.at))
  assert.ok(r.opensSent.every(x => x.at < firstDone), JSON.stringify({ sent: r.opensSent, done: r.opensDone }))
  for (const s of ['NVDA', 'TSLA', 'META']) assert.match(r.sk[s] || '', /limite posizioni/, `${s}: ${r.sk[s]}`)
  // ogni titolo al massimo un ordine
  assert.ok(Object.values(bySym(r.opens.map(c => c.body.symbol))).every(n => n === 1))
})

await test('la lettura dei prezzi non si ferma mentre gli ordini sono in volo (ordine lento 5 s): letture a ~1 s, intervalli registrati', async () => {
  const r = await scenario({ crossAt: { AAPL: 2 }, slow: { AAPL: 5 } })
  assert.equal(r.rows.length, 1)
  const sent = r.opensSent[0].at, done = r.opensDone[0].at
  assert.ok(done - sent >= 5000, `ordine in volo ${done - sent} ms`)
  const L = r.logs[0]
  assert.ok(L.gaps && L.gaps.max <= 1500, JSON.stringify(L.gaps))
  // tempi dell'entrata: lettura precedente, intervallo tra letture, ordini in volo, invio e riempimento
  const tm = r.rows[0].exchange.timing
  assert.equal(tm.src, 'veloce')
  assert.ok(tm.prevAt < tm.signalAt && tm.signalAt - tm.prevAt <= 1500, JSON.stringify(tm))
  assert.equal(tm.prevPx, 100)
  assert.ok(tm.pollGapMs > 0 && tm.pollGapMs <= 1500)
  assert.equal(tm.inflight, 0)
  assert.ok(tm.orderAt >= tm.signalAt && tm.fillAt >= tm.orderAt)
})

await test('segnale che arriva mentre un altro ordine è in volo: parte subito, senza aspettare il primo', async () => {
  const r = await scenario({ crossAt: { AAPL: 1, MSFT: 3 }, slow: { AAPL: 6 } })
  assert.equal(r.rows.length, 2)
  const aDone = r.opensDone.find(x => x.sym === 'AAPL').at, mSent = r.opensSent.find(x => x.sym === 'MSFT').at
  assert.ok(mSent < aDone, `MSFT inviato a ${mSent - T(570)} ms, AAPL finito a ${aDone - T(570)} ms`)
  const m = r.rows.find(p => p.symbol === 'MSFT').exchange.timing
  assert.equal(m.inflight, 1)
  assert.ok(m.signalAt - T(570, 3) < 1500, `MSFT letto ${m.signalAt - T(570)} ms dopo le 9:30`)
})

await test('ordine che fallisce: nessuna posizione, titolo scartato, il posto si libera per il segnale successivo (come ordini in fila)', async () => {
  const r = await scenario({ crossAt: { AAPL: 2, MSFT: 2, AMZN: 2 }, maxPos: 2, fail: ['AAPL'], slow: { AAPL: 2 } })
  assert.equal(r.opensSent.length, 3) // AAPL (rifiutato), MSFT, AMZN: AMZN aspetta il posto tenuto da AAPL e parte quando si libera
  assert.deepEqual(r.rows.map(p => p.symbol).sort(), ['AMZN', 'MSFT'])
  assert.match(r.sk.AAPL || '', /ordine non riuscito|non operabile/)
  assert.ok(!r.ex.positions.some(p => p.symbol === 'AAPLUSDT'), 'posizione fantasma su AAPL')
  // mai più di 2 ordini nello stesso momento oltre il massimo
  assert.ok(r.notes.some(n => /AAPL/.test(n.title)))
  // nessuna posizione senza stop
  for (const p of r.ex.positions) assert.ok(r.ex.tpsl.some(t => t.positionId === p.positionId), `stop mancante su ${p.symbol}`)
})

await test('saldo libero prenotato: con spazio per 2 margini e 5 segnali insieme si aprono solo 2 trade', async () => {
  // margine per trade = 10% di 300 = 30 USDT; saldo totale 1000, saldo libero 70 (930 nella posizione manuale) → ne stanno 2
  const r = await scenario({ crossAt: { AAPL: 2, MSFT: 2, AMZN: 2, NVDA: 2, TSLA: 2 }, manualMargin: 930, slow: { AAPL: 3, MSFT: 3 } })
  assert.equal(r.opens.length, 2, JSON.stringify(r.sk))
  assert.equal(r.rows.length, 2)
  const totalMargin = r.rows.reduce((a, p) => a + p.margin, 0)
  assert.ok(totalMargin <= 70, `margine impegnato ${totalMargin}`)
  assert.equal(r.ex.positions.find(p => p.positionId === '777').qty, 93) // posizione manuale intatta
  for (const s of ['AMZN', 'NVDA', 'TSLA']) assert.match(r.sk[s] || '', /saldo disponibile/, `${s}: ${r.sk[s]}`)
})

await test('stessa funzione richiamata due volte insieme: mai due ordini sullo stesso titolo', async () => {
  const r = await scenario({ crossAt: { AAPL: 2, MSFT: 2, AMZN: 4 }, slow: { AAPL: 3, MSFT: 1 }, calls: 2 })
  const n = bySym(r.opens.map(c => c.body.symbol))
  assert.deepEqual(n, { AAPLUSDT: 1, MSFTUSDT: 1, AMZNUSDT: 1 }, JSON.stringify(n))
  assert.equal(r.rows.length, 3)
  for (const s of ['AAPL', 'MSFT', 'AMZN']) assert.equal(r.D.tables.wt_meta.filter(m => m.key === `claim:live:${DAY}:${s}`).length, 1)
})

for (const [name, opts] of [
  ['capitale dedicato 300, margine 10%', {}],
  ['capitale dedicato 100 e margine 5% (molto sotto il saldo di 1000)', { capital: 100, marginPct: 5 }],
]) {
  await test(`lettura dello stato lenta che arriva dopo il salvataggio di un ordine: massimo 3, 5 segnali → al massimo 3 posizioni (${name})`, async () => {
    const r = await scenario({ staleLoad: true, crossAt: { AAPL: 5, MSFT: 5, AMZN: 16, NVDA: 25, TSLA: 25 }, maxPos: 3, slow: { AAPL: 9, MSFT: 9 }, maxRun: 40000, ...opts })
    assert.ok(r.opensSent.length <= 3, `ordini inviati: ${r.opensSent.map(x => x.sym)}`)
    assert.equal(r.rows.length, 3, JSON.stringify(r.sk))
    assert.ok(r.ex.positions.length <= 3)
    // gli altri scartati per il limite, non per il saldo
    for (const s of ['NVDA', 'TSLA']) assert.match(r.sk[s] || '', /limite posizioni/, `${s}: ${r.sk[s]}`)
  })
}

await test("ultima barriera: con la memoria vuota, le posizioni lette dal database e dall'exchange bloccano l'ordine oltre il massimo", async () => {
  const { strategySymbols, openSignal, entryEnv, accountGate } = await import('../server/strategy.js')
  const { adapter } = await import('../server/exchanges/index.js')
  let clock = T(570, 30)
  const realNow = Date.now, realFetch = globalThis.fetch
  Date.now = () => clock
  const ex = fakeBitunix({ prices: Object.fromEntries(SYMS.map(s => [`${s}USDT`, 102])) })
  ex.clock = () => clock
  // AAPL salvata nel database; MSFT eseguita sull'exchange ma non ancora salvata (solo prenotata); GOOGL manuale (non conta)
  ex.positions.push({ positionId: '900', symbol: 'MSFTUSDT', side: 1, qty: 1, entry: 102, marginMode: 'ISOLATION', leverage: 5, ctime: T(570, 10) })
  ex.positions.push({ positionId: '901', symbol: 'GOOGLUSDT', side: 1, qty: 1, entry: 100, marginMode: 'CROSS', leverage: 10, ctime: T(500) })
  globalThis.fetch = ex.fetch
  const lim = Object.fromEntries(STRATEGY_SYMBOLS.map(x => [x, { available: true, maxLev: 50, tiers: null, fundingH: 8 }]))
  const D = fakeDb({
    wt_accounts: [{ mode: 'live', enabled: true, settings: { symbols: SYMS, capitalMode: 'dedicated', capitalDedicated: 300, maxPos: 2, leverage: 5, marginPct: 10, movePct: 1.25, room: 0, maxDayLoss: 10, brakePct: 0 } }],
    wt_prep: [], wt_positions: [{ id: 1, mode: 'live', day: DAY, symbol: 'AAPL', status: 'open', side: 1, exchange: { positionId: '899' } }],
    wt_meta: [
      { key: 'pairs', value: { at: clock, list: SYMS.map(s => ({ symbol: `${s}USDT`, basePrecision: 2, minQty: 0.01, quotePrecision: 2, maxLeverage: 50 })) } },
      { key: 'capital:live', value: { set: 300, start: 300, startAt: 0, current: 300, lossRef: 300, trades: 0, history: [] } },
      { key: 'bitunix:limits', value: { at: clock, data: lim } },
      { key: `claim:live:${DAY}:AAPL`, value: {} }, { key: `claim:live:${DAY}:MSFT`, value: {} },
    ],
  })
  __setDb(D.client)
  try {
    const seen = await strategySymbols('live', DAY, adapter('bitunix'))
    assert.deepEqual([...seen].sort(), ['AAPL', 'MSFT'])
    const { settingsFor } = await import('../shared/opening.js')
    const acc = { ...D.tables.wt_accounts[0], s: settingsFor('live', D.tables.wt_accounts[0].settings) }
    const ctx = { ex: 'bitunix', today: DAY, nowMin: 570, notes: [], accounts: { live: D.tables.wt_accounts[0] }, braked: {}, mindex: null }
    const env = await entryEnv(ctx)
    const gate = await accountGate(env, ctx, acc, []) // memoria vuota: nessuna posizione conosciuta
    const sig = { k: { t: T(570), min: 570, o: 102, h: 102, l: 102, c: 102, v: 1 }, side: 1, entry: 102, open: 100, R: null, level: 101.5625 }
    const row = await openSignal(env, ctx, gate, [], { sym: 'AMZN', sig, prep: { ok: true, unit: 1, levels: [] }, price: 102, timing: { src: 'veloce', signalAt: clock } })
    assert.equal(row, null)
    assert.ok(!ex.calls.some(c => c.path.endsWith('/place_order')), 'ordine inviato oltre il massimo')
    assert.match(env.skips.live?.AMZN || '', /limite posizioni/)
  } finally { globalThis.fetch = realFetch; Date.now = realNow }
})

for (const [s, n] of results) console.log(s.padEnd(7), n)
const bad = results.filter(r => r[0] !== 'OK').length
console.log(bad ? `\n${bad} prove fallite` : `\n${results.length} prove superate`)
process.exit(bad ? 1 : 0)
