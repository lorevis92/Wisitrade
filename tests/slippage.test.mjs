// Prove dello slittamento vero del Reale (node tests/slippage.test.mjs, server/slippage.js) e dell'assenza della Prova:
// misura per tipo d'entrata e d'uscita dai trade chiusi del Reale, salvataggio per exchange, vista del Reale; le righe della
// vecchia Prova rimaste nel database non vengono mai lette né eseguite. Nessuna chiamata vera: database in memoria.
import assert from 'node:assert/strict'
import { nyTs } from '../shared/time.js'
import { fakeDb } from './fakes.mjs'
import { measureSlip, updateLiveSlip, loadLiveSlip, SLIP_DEFAULT } from '../server/slippage.js'
import { ACCOUNT_KEYS, isAccount } from '../shared/venues.js'

const DAY = '2026-11-10'
const T = (min, sec = 0) => nyTs(DAY, 0) + min * 60000 + sec * 1000
const results = []
const test = async (name, fn) => { try { await fn(); results.push(['OK', name]) } catch (e) { results.push(['ERRORE', `${name} · ${e.stack?.split('\n').slice(0, 3).join(' ')}`]) } }
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${msg || ''} ${a} invece di ${b}`)
const { __setDb } = await import('../server/db.js')

// trade chiusi del Reale: 6 uscite a candela chiusa (entrata veloce), 5 chiusure del freno, uno stop dell'exchange
function liveRows(mode = 'live') {
  const rows = []
  for (let i = 0; i < 6; i++) rows.push({ mode, status: 'closed', day: DAY, side: 1, reason: 'nessuna conferma', closed_at: T(600 + i), exchange: { timing: { src: 'veloce' }, slip: { sigPx: 100, fillIn: 100.02, fillOut: 99.9 }, rec: { exits: [{ kind: 'finale', readPx: 100 }] } } })
  for (let i = 0; i < 5; i++) rows.push({ mode, status: 'closed', day: DAY, side: -1, reason: 'freno di mercato', closed_at: T(590, i * 2), exchange: { timing: { src: 'veloce' }, slip: { sigPx: 50, fillIn: 49.99, sigOut: 50, fillOut: 50 * (1 + (0.1 + 0.05 * i) / 100) } } })
  rows.push({ mode, status: 'closed', day: DAY, side: 1, reason: 'stop loss (Bitunix)', closed_at: T(620), exchange: { timing: { src: 'minuto' }, slip: { byExchange: true, sigPx: 10, fillIn: 10.01, fillOut: 9.5, sigOut: 9.51 } } })
  return rows
}

await test('misura: entrata letto → eseguito, freno base + passo per posizione, pochi trade = valore predefinito', async () => {
  const v = measureSlip(liveRows().sort((a, b) => b.closed_at - a.closed_at))
  near(v.in_veloce.pct, 0.02); assert.equal(v.in_veloce.n, 11); assert.equal(v.in_veloce.src, 'vivo')
  near(v.candela.pct, 0.1); assert.equal(v.candela.n, 6)
  near(v.freno.pct, 0.1); near(v.freno.step, 0.05); assert.equal(v.freno.n, 5)
  assert.equal(v.in_minuto.pct, SLIP_DEFAULT); assert.equal(v.in_minuto.n, 1); assert.equal(v.in_minuto.src, 'predefinito') // 1 trade: troppo pochi
  assert.equal(v.segue.pct, SLIP_DEFAULT); assert.equal(v.chiusura.n, 0)                                           // lo stop dell'exchange non conta
  // mai negativo: un'esecuzione media migliore del prezzo letto non diventa un vantaggio
  const good = Array.from({ length: 6 }, (_, i) => ({ day: DAY, side: 1, reason: 'resistenza', closed_at: T(600 + i), exchange: { timing: { src: 'veloce' }, slip: { sigPx: 100, fillIn: 99.9, fillOut: 100.2 }, rec: { exits: [{ readPx: 100 }] } } }))
  const g = measureSlip(good)
  assert.equal(g.in_veloce.pct, 0); assert.equal(g.candela.pct, 0)
})

await test('salvataggio per exchange senza Prova: legge solo i trade del Reale di quell\'exchange', async () => {
  // trade del Reale Bitunix e Bitget, più trade della vecchia Prova con slittamenti assurdi che non devono contare
  const old = liveRows('paper').map(r => ({ ...r, exchange: { ...r.exchange, slip: { ...r.exchange.slip, fillIn: 200 } } }))
  const D = fakeDb({ wt_meta: [], wt_positions: [...liveRows('live'), ...liveRows('live:bitget'), ...old].map((r, i) => ({ id: i + 1, ...r })) })
  __setDb(D.client)
  const bx = await updateLiveSlip(T(990), 'bitunix'), bg = await updateLiveSlip(T(990), 'bitget')
  near(bx.values.in_veloce.pct, 0.02); near(bg.values.in_veloce.pct, 0.02)
  assert.ok(D.tables.wt_meta.some(m => m.key === 'liveslip') && D.tables.wt_meta.some(m => m.key === 'liveslip:bitget'))
  near((await loadLiveSlip('bitget')).values.freno.step, 0.05)
})

await test('conti della strategia: solo il Reale; le righe della vecchia Prova non si eseguono', async () => {
  assert.deepEqual(ACCOUNT_KEYS, ['live', 'live:bitget'])
  assert.ok(isAccount('live') && isAccount('live:bitget') && !isAccount('paper') && !isAccount('paper:bitget'))
  // Prova accesa nel database, Reale spento: il controllo ogni minuto non fa niente e non chiede candele
  const D = fakeDb({
    wt_accounts: [
      { mode: 'paper', enabled: true, balance: 300, start_balance: 300, updated_at: 0, settings: { symbols: ['AAPL'] } },
      { mode: 'paper:bitget', enabled: true, balance: 300, start_balance: 300, updated_at: 0, settings: { symbols: ['AAPL'] } },
      { mode: 'live', enabled: false, balance: 0, start_balance: 0, updated_at: 0, settings: {} },
      { mode: 'live:bitget', enabled: false, balance: 0, start_balance: 0, updated_at: 0, settings: {} },
    ],
    wt_positions: [], wt_meta: [], wt_prep: [{ day: DAY, symbol: 'AAPL', data: { ok: true, unit: 1, levels: [] }, created_at: 0 }],
  })
  __setDb(D.client)
  const { runStrategy, strategyNeeds, strategyOpenSymbols } = await import('../server/strategy.js')
  const info = { date: DAY, minutes: 575, isWeekday: true }
  const needs = await strategyNeeds(info)
  assert.deepEqual(needs, { bitunix: [], bitget: [] })
  assert.deepEqual(await strategyOpenSymbols(), { bitunix: [], bitget: [] })
  const r = await runStrategy({}, info)
  assert.equal(r.skipped, 'nessuna modalità attiva')
  assert.equal(D.tables.wt_positions.length, 0)
})

for (const [s, n] of results) console.log(s.padEnd(7), n)
const bad = results.filter(r => r[0] !== 'OK').length
console.log(`\n${results.length - bad} prove superate${bad ? `, ${bad} fallite` : ''}`)
process.exit(bad ? 1 : 0)
