// Prove dell'ordine vero dei segnali nella Simulazione (node tests/order.test.mjs, docs/reale-vs-simulazione.md): registro
// compatto degli scambi al secondo, segnali dello stesso minuto in fila per istante di superamento della soglia, lato nella
// prima candela dagli scambi, giorni senza dati come prima. Nessuna chiamata vera.
import assert from 'node:assert/strict'
import { nyTs, addDays, weekdayOf } from '../shared/time.js'
import { normalizeSettings, isTradingDay, pathOf } from '../shared/opening.js'
import { runSimulation } from '../shared/engine.js'
import { secsRecord, crossSec, highFirst } from '../shared/secs.js'

const results = []
const test = async (name, fn) => { try { await fn(); results.push(['OK', name]) } catch (e) { results.push(['ERRORE', `${name} · ${e.stack?.split('\n').slice(0, 3).join(' ')}`]) } }

// 12 giorni tranquilli, poi il giorno della prova: la candela delle 9:30 di ogni titolo è data da bar930[sym]
function makeDays(syms, bar930) {
  const days = {}
  let d = '2026-10-20', k = 0
  while (k < 13) {
    if (isTradingDay(d, weekdayOf(d))) {
      days[d] = {}
      for (const sym of syms) {
        const bars = []
        for (let m = 540; m < 990; m++) {
          let p = 100 + Math.sin(m / 7) * 0.4, b = null
          if (k === 12 && m === 570) b = bar930[sym]
          else if (k === 12 && m > 570) { const c = bar930[sym].c; b = { o: c, h: c + 0.05, l: c - 0.05, c } }
          if (k === 12 && m < 570) p = 100
          bars.push({ t: nyTs(d, m), v: 100, min: m, ...(b || { o: p, h: p + 0.15, l: p - 0.15, c: p }) })
        }
        days[d][sym] = bars
      }
      k++
    }
    d = addDays(d, 1)
  }
  return { days, last: Object.keys(days).sort().at(-1) }
}
const base = { room: 0, capitalMode: 'fixed', capitalFixed: 100, leverage: 5, brakePct: 0, maxDayLoss: 0, maxTotalLoss: 0, movePct: 1, pick: 'list', slip: 0 }

await test('registro compatto: secondo del superamento di una soglia e quale estremo viene prima nel minuto', async () => {
  const t0 = nyTs('2026-11-05', 570)
  const T = [[0.2, 100], [3, 99.2], [8, 98.7], [20, 101.4], [65, 100.5], [70, 99]].map(([s, px]) => ({ ts: t0 + s * 1000, px }))
  const r = secsRecord(T, t0)
  assert.deepEqual(r.f, [0, 100])
  assert.equal(crossSec(r, -1, 98.75), 8)
  assert.equal(crossSec(r, 1, 101.25), 20)
  assert.equal(crossSec(r, 1, 102), null)
  assert.equal(highFirst(r, 570), false) // nel primo minuto il minimo (8 s) viene prima del massimo (20 s)
  assert.equal(highFirst(r, 571), true)
  assert.equal(highFirst(r, 572), null)
  assert.deepEqual(pathOf({ o: 1, h: 2, l: 0, c: 1, path: [1, 2, 0, 1] }), [1, 2, 0, 1])
})

await test('segnali nello stesso minuto oltre i posti: senza dati per lista, con i dati per istante vero del superamento', async () => {
  // NVDA e AMD superano tutti e due la soglia long nella candela delle 9:30; un solo posto
  const bar = { o: 100, h: 102, l: 99.9, c: 101.8 }
  const { days, last } = makeDays(['NVDA', 'AMD'], { NVDA: bar, AMD: bar })
  const s = normalizeSettings({ ...base, symbols: ['NVDA', 'AMD'], maxPos: 1 })
  const r0 = runSimulation(days, s, { from: last, to: last, capital: 100, analysis: false })
  assert.deepEqual(r0.trades.map(t => t.symbol), ['NVDA'])
  assert.deepEqual(r0.daily[0].order, { src: 'lista', known: 0, n: 2 })
  // scambi: AMD supera 101,25 al secondo 4, NVDA al secondo 40
  const rec = sec => ({ f: [0, 100], up: [[sec, 101.3], [55, 102]], dn: [[30, 99.9]], ex: [[55, 30], null, null, null, null] })
  const od = { [last]: { src: 'scambi', syms: { NVDA: rec(40), AMD: rec(4) } } }
  const r1 = runSimulation(days, s, { from: last, to: last, capital: 100, analysis: false, orderData: od })
  assert.deepEqual(r1.trades.map(t => t.symbol), ['AMD'])
  assert.deepEqual(r1.daily[0].order, { src: 'scambi', known: 2, n: 2 })
  // registro del controllo veloce (Bitunix): stessa cosa con gli istanti letti dal Reale
  const odR = { [last]: { src: 'registro', syms: { NVDA: { at: nyTs(last, 570) + 30000, side: 1 }, AMD: { at: nyTs(last, 570) + 9000, side: 1 } } } }
  const r2 = runSimulation(days, s, { from: last, to: last, capital: 100, analysis: false, orderData: odR })
  assert.deepEqual(r2.trades.map(t => t.symbol), ['AMD'])
  assert.equal(r2.daily[0].order.src, 'registro')
  // dati solo per un titolo: quello con l'istante prima, l'altro dopo; il giorno risulta "in parte"
  const r3 = runSimulation(days, s, { from: last, to: last, capital: 100, analysis: false, orderData: { [last]: { src: 'scambi', syms: { AMD: rec(50) } } } })
  assert.deepEqual(r3.trades.map(t => t.symbol), ['AMD'])
  assert.deepEqual(r3.daily[0].order, { src: 'scambi', known: 1, n: 2 })
})

await test('prima candela che tocca tutte e due le soglie: lato dagli scambi invece che dall\'estremo più vicino', async () => {
  // massimo 102 (lontano), minimo 98,7 (vicino): senza dati la Simulazione suppone prima il minimo → short
  const bar = { o: 100, h: 102, l: 98.7, c: 101.5 }
  const { days, last } = makeDays(['NVDA'], { NVDA: bar })
  const s = normalizeSettings({ ...base, symbols: ['NVDA'], maxPos: 1 })
  const r0 = runSimulation(days, s, { from: last, to: last, capital: 100, analysis: false })
  assert.equal(r0.trades[0].side, -1)
  // negli scambi il massimo viene prima (secondo 6) del minimo (secondo 40): long
  const od = { [last]: { src: 'scambi', syms: { NVDA: { f: [0, 100], up: [[6, 101.3], [10, 102]], dn: [[40, 98.7]], ex: [[10, 40], null, null, null, null] } } } }
  const r1 = runSimulation(days, s, { from: last, to: last, capital: 100, analysis: false, orderData: od })
  assert.equal(r1.trades[0].side, 1)
  // giorni senza dati: niente cambia (stessi trade di prima)
  const r2 = runSimulation(days, s, { from: last, to: last, capital: 100, analysis: false, orderData: { '2026-01-02': od[last] } })
  assert.deepEqual(r2.trades.map(t => [t.symbol, t.side, t.entry, t.exit]), r0.trades.map(t => [t.symbol, t.side, t.entry, t.exit]))
})

for (const [s, n] of results) console.log(s.padEnd(7), n)
const bad = results.filter(r => r[0] !== 'OK').length
console.log(bad ? `\n${bad} prove fallite` : `\n${results.length} prove superate`)
process.exit(bad ? 1 : 0)
