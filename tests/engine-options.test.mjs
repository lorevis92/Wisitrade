// Prove delle opzioni della Simulazione aggiunte per il congelamento delle regole (node tests/engine-options.test.mjs):
// posizioni aperte insieme (margine = capitale / N, posto liberato riusato solo dentro la finestra d'entrata), slittamento
// misurato per tipo, Reale sempre con il limite al giorno; storico di Bitget letto con il campo `ctime`. Nessuna chiamata vera.
import assert from 'node:assert/strict'
import { nyTs, addDays, weekdayOf } from '../shared/time.js'
import { normalizeSettings, settingsFor, isTradingDay } from '../shared/opening.js'
import { runSimulation, exitSlipKind } from '../shared/engine.js'

const results = []
const test = async (name, fn) => { try { await fn(); results.push(['OK', name]) } catch (e) { results.push(['ERRORE', `${name} · ${e.stack?.split('\n').slice(0, 3).join(' ')}`]) } }
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} invece di ${b}`)

// 12 giorni di storico tranquillo per n titoli, poi un giorno in cui ogni titolo sale dalle 9:31 (segnale long) e,
// se drop[sym], scende di colpo al minuto indicato (lo stop chiude e libera il posto)
function makeDays(syms, { jumpAt = {}, drop = {} } = {}) {
  const days = {}
  let d = '2026-10-20', k = 0
  while (k < 13) {
    if (isTradingDay(d, weekdayOf(d))) {
      days[d] = {}
      for (const sym of syms) {
        const bars = []
        for (let m = 540; m < 990; m++) {
          let p = 100 + Math.sin(m / 7) * 0.4
          const j = jumpAt[sym] ?? 571
          if (k === 12 && m >= j) p = 104 + (m - j) * 0.02
          if (k === 12 && drop[sym] && m >= drop[sym]) p = 90
          bars.push({ t: nyTs(d, m), o: p, h: p + 0.15, l: p - 0.15, c: p, v: 100, min: m })
        }
        days[d][sym] = bars
      }
      k++
    }
    d = addDays(d, 1)
  }
  return { days, last: Object.keys(days).sort().at(-1) }
}
const SYMS = ['NVDA', 'AMD', 'MU', 'TSM', 'ARM']

await test('posizioni aperte insieme: al massimo N, margine = capitale / N, posti pieni = segnale saltato', async () => {
  const { days, last } = makeDays(SYMS)
  const s = normalizeSettings({ symbols: SYMS, room: 0, capitalMode: 'percent', capitalPct: 100, leverage: 5, posMode: 'open', maxOpen: 3, brakePct: 0, maxDayLoss: 0 })
  const r = runSimulation(days, s, { from: last, to: last, capital: 300, analysis: false })
  assert.equal(r.n, 3, JSON.stringify(r.skips))
  for (const t of r.trades) near(t.margin, 100) // 300 / 3
  assert.ok(r.skips.some(x => /posti pieni/.test(x.why) && x.n === 2))
  // regola attuale (al giorno): 10 al giorno, margine 10% → tutti e 5
  const d = runSimulation(days, normalizeSettings({ ...s, posMode: 'day' }), { from: last, to: last, capital: 300, analysis: false })
  assert.equal(d.n, 5); for (const t of d.trades) near(t.margin, 30)
})

await test('posizioni aperte insieme: un posto liberato si riusa per un segnale dopo, solo dentro la finestra d\'entrata', async () => {
  // NVDA e AMD alle 9:31, NVDA crolla alle 9:40 (stop: posto libero); MU segnala alle 9:50 (dentro), TSM alle 10:10 (fuori)
  const { days, last } = makeDays(['NVDA', 'AMD', 'MU', 'TSM'], { jumpAt: { MU: 590, TSM: 610 }, drop: { NVDA: 580 } })
  const s = normalizeSettings({ symbols: ['NVDA', 'AMD', 'MU', 'TSM'], room: 0, capitalMode: 'percent', capitalPct: 100, leverage: 5, posMode: 'open', maxOpen: 2, brakePct: 0, maxDayLoss: 0, maxTotalLoss: 0 })
  const r = runSimulation(days, s, { from: last, to: last, capital: 300, analysis: false })
  const syms = r.trades.map(t => t.symbol).sort()
  assert.deepEqual(syms, ['AMD', 'MU', 'NVDA'], JSON.stringify(r.trades.map(t => [t.symbol, t.reason])))
})

await test('slittamento misurato per tipo: entrata e uscite con il valore del loro tipo, freno che cresce con la posizione', async () => {
  assert.equal(exitSlipKind('nessuna conferma'), 'candela'); assert.equal(exitSlipKind('chiusura'), 'chiusura')
  assert.equal(exitSlipKind('freno di mercato'), 'freno'); assert.equal(exitSlipKind('ritracciamento'), 'segue'); assert.equal(exitSlipKind('stop loss'), 'segue')
  const { days, last } = makeDays(['NVDA'])
  const s = normalizeSettings({ symbols: ['NVDA'], room: 0, capitalMode: 'fixed', capitalFixed: 100, marginPct: 10, leverage: 5, slip: 0, brakePct: 0, maxDayLoss: 0 })
  const kinds = { in_veloce: { pct: 0.2 }, candela: { pct: 0.1 }, segue: { pct: 0.3 }, chiusura: { pct: 0.05 }, freno: { pct: 0.2, step: 0.05 } }
  const base = runSimulation(days, s, { from: last, to: last, capital: 300, analysis: false })
  const live = runSimulation(days, s, { from: last, to: last, capital: 300, analysis: false, slipKinds: kinds })
  const b = base.trades[0], l = live.trades[0]
  near(l.entry, b.entry * 1.002) // entrata long: +0,2%
  const k = exitSlipKind(l.reason)
  near(l.exit, b.exit * (1 - kinds[k].pct / 100))
})

await test('Reale: sempre limite al giorno, anche se le impostazioni salvate dicono "aperte insieme"', async () => {
  const s = settingsFor('live:bitget', { posMode: 'open', maxOpen: 5 })
  assert.equal(s.posMode, 'day')
  assert.equal(settingsFor('sim', { posMode: 'open' }).posMode, 'open')
  assert.equal(normalizeSettings({}).posMode, 'day'); assert.equal(normalizeSettings({}).slipLive, true)
})

await test('Bitget: storico delle posizioni chiuse riconosciuto con il campo `ctime` dell\'API', async () => {
  process.env.BITGET_API_KEY = 'k'; process.env.BITGET_API_SECRET = 's'; process.env.BITGET_API_PASSPHRASE = 'p'
  const realFetch = globalThis.fetch
  const cTime = 1795789821244
  globalThis.fetch = async url => {
    const u = new URL(String(url))
    if (u.pathname.endsWith('/position/history-position')) return new Response(JSON.stringify({ code: '00000', data: { list: [
      { symbol: 'HPEUSDT', holdSide: 'short', ctime: String(cTime - 3600000), closeAvgPrice: '40', openFee: '-0.01', closeFee: '-0.01', totalFunding: '0', netProfit: '1' },
      { symbol: 'HPEUSDT', holdSide: 'short', ctime: String(cTime), utime: String(cTime + 600000), closeAvgPrice: '42.9', openAvgPrice: '41.93', openFee: '-0.0179', closeFee: '-0.0183', totalFunding: '-0.002', netProfit: '-0.72', openTotalPos: '0.71' },
    ] } }), { status: 200 })
    return new Response(JSON.stringify({ code: '404' }), { status: 404 })
  }
  try {
    const { bitget } = await import('../server/exchanges/bitget.js')
    const h = await bitget.positionHistory('HPEUSDT', `HPEUSDT|short|${cTime}`)
    assert.ok(h, 'posizione non trovata')
    assert.equal(h.closePrice, 42.9); near(h.fee, -0.0362); assert.equal(h.funding, -0.002); assert.equal(h.raw.ctime, cTime)
  } finally { globalThis.fetch = realFetch }
})

await test('slittamento dalla soglia (in_soglia) usato per le entrate se misurato; impatto e tetto per ordine (solo analisi)', async () => {
  const { days, last } = makeDays(['NVDA'])
  const s = normalizeSettings({ symbols: ['NVDA'], room: 0, capitalMode: 'fixed', capitalFixed: 100, marginPct: 10, leverage: 5, slip: 0, brakePct: 0, maxDayLoss: 0 })
  const base = runSimulation(days, s, { from: last, to: last, capital: 300, analysis: false })
  const kinds = { in_soglia: { pct: 0.6, src: 'vivo' }, in_veloce: { pct: 0.2 }, candela: { pct: 0 }, segue: { pct: 0 }, chiusura: { pct: 0 }, freno: { pct: 0 } }
  near(runSimulation(days, s, { from: last, to: last, capital: 300, analysis: false, slipKinds: kinds }).trades[0].entry, base.trades[0].entry * 1.006)
  near(runSimulation(days, s, { from: last, to: last, capital: 300, analysis: false, slipKinds: { ...kinds, in_soglia: { pct: 0.6, src: 'predefinito' } } }).trades[0].entry, base.trades[0].entry * 1.002)
  // impatto: +0,1% per lato sull'entrata; tetto: valore dell'ordine al massimo 20 USDT (era 50)
  const imp = runSimulation(days, s, { from: last, to: last, capital: 300, analysis: false, impact: () => 0.1 })
  near(imp.trades[0].entry, base.trades[0].entry * 1.001)
  const capd = runSimulation(days, s, { from: last, to: last, capital: 300, analysis: false, maxNotional: { NVDA: 20 } })
  near(capd.trades[0].margin, 4); assert.ok(capd.trades[0].entry * capd.trades[0].qty <= 20 + 1e-6)
})

await test('Bitget: risultato del trade = profitto netto di Bitget (net), anche con prezzi medi arrotondati', async () => {
  const realFetch = globalThis.fetch
  const cTime = 1795789821244
  globalThis.fetch = async url => {
    const u = new URL(String(url))
    if (u.pathname.endsWith('/position/history-position')) return new Response(JSON.stringify({ code: '00000', data: { list: [
      { symbol: 'DJTUSDT', holdSide: 'long', ctime: String(cTime), closeAvgPrice: '3.404', openAvgPrice: '3.36', openFee: '-0.0173', closeFee: '-0.0173', totalFunding: '0', netProfit: '-0.06183433', pnl: '-0.0272', openTotalPos: '1' },
    ] } }), { status: 200 })
    return new Response(JSON.stringify({ code: '404' }), { status: 404 })
  }
  try {
    const { bitget } = await import('../server/exchanges/bitget.js')
    const h = await bitget.positionHistory('DJTUSDT', `DJTUSDT|long|${cTime}`)
    assert.equal(h.net, -0.06183433); assert.equal(h.closePrice, 3.404)
  } finally { globalThis.fetch = realFetch }
})

for (const [k, n] of results) console.log(`${k.padEnd(7)} ${n}`)
const bad = results.filter(r => r[0] !== 'OK').length
console.log(`\n${results.length - bad} prove superate${bad ? `, ${bad} fallite` : ''}`)
process.exit(bad ? 1 : 0)
