// Prove della «Prova» di Liquidità (conto finto): entrata, pareggio e ritorno, stop trascinato, ritorno ad automatico, chiusura a mano,
// app chiusa, controllo interrotto, funding, liquidazione, storico. E soprattutto: dalla Prova non parte MAI un ordine vero.
// Prezzi, database e orologio finti. node tests/liquidity-paper.test.mjs
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fakeDb } from './fakes.mjs'
import { __setDb, getMeta, setMeta } from '../server/db.js'
import { P, runPaper as runLoop, openPaper, movePaper, autoPaper, closePaper, resetPaper, paperView, paperTrades, paperPlan, paperGhosts, __reset } from '../server/liquidity-paper.js'
import { R } from '../server/rate.js'
import { paperQuote, paperStats, netAt, PAPER_START } from '../shared/paper.js'
import { layoutTags, TAG_H } from '../src/lib/tags.js'
import { bePrice, FEE, cashbackR } from '../shared/liquidity.js'

// tutto acceso apposta: chiavi e LIVE_TRADING come in produzione. Se la Prova provasse a inviare un ordine, qui si vedrebbe
Object.assign(process.env, { BITUNIX_API_KEY: 'finta', BITUNIX_SECRET_KEY: 'finta', LIVE_TRADING: 'on' })
const results = [], test = async (n, fn) => { try { await fn(); results.push(['OK', n]) } catch (e) { results.push(['ERRORE', `${n} · ${e.stack.split('\n').slice(0, 5).join(' ')}`]) } }
const M1 = 60000, T0 = 1_800_000_000_000, PX = 50000
const perf = performance.now.bind(performance); let skew = 0; performance.now = () => perf() + (skew += 300) // il limite di velocità non rallenta le prove
let db, clock, hist, notes, net, priceAt, funding, broken
const ok = data => new Response(JSON.stringify({ code: 0, data }))
// il prezzo è una funzione del tempo: candele da 1 minuto costruite dai prezzi al secondo, come le vedrebbe chi legge Bitunix
function bar(t) { const to = Math.min(clock, t + M1 - 1000), l = []; for (let s = t; s <= to; s += 1000) l.push(priceAt(s)); return { t, o: l[0], h: Math.max(...l), l: Math.min(...l), c: l.at(-1) } }
async function setup(price = () => PX) {
  clock = T0; priceAt = price; notes = []; net = []; funding = []; broken = null; __reset()
  db = fakeDb({ wt_meta: [{ key: 'pairs', value: { at: Date.now(), list: [{ symbol: 'BTCUSDT', maxLeverage: 200, basePrecision: 4, minQty: 0.0001, quotePrecision: 1, api: true }] } }], wt_accounts: [], wt_positions: [], wt_subs: [] })
  __setDb(db.client)
  globalThis.fetch = async (u, i = {}) => {
    const x = new URL(u), q = x.searchParams; net.push({ method: i.method || 'GET', path: x.pathname, headers: i.headers || {} })
    if (broken?.()) throw new Error('rete')
    if (x.pathname.endsWith('/market/kline')) {
      assert.equal(q.get('interval'), '1m'); const end = Math.min(clock, +q.get('endTime') || Infinity), out = []
      for (let t = Math.floor(end / M1) * M1 - (end === clock ? M1 : 0), n = 0; n < +q.get('limit'); t -= M1, n++) out.push(bar(t))
      return ok(out.map(b => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, baseVol: 1 })))
    }
    if (x.pathname.endsWith('/market/depth')) return ok({ asks: [[String(priceAt(clock) * 1.0001), '1']], bids: [[String(priceAt(clock) * 0.9999), '1']] })
    if (x.pathname.endsWith('/get_funding_rate_history')) return ok(funding.filter(f => f.fundingTime <= clock))
    if (x.pathname.endsWith('/get_position_tiers')) return ok([{ startValue: 0, endValue: 1e5, leverage: 200, maintenanceMarginRate: 0.003 }])
    throw new Error('richiesta inattesa ' + x.pathname)
  }
  Object.assign(P, { stream: () => null, now: () => clock, sleep: async ms => { clock += ms }, notify: async p => { notes.push(p) }, atr: async () => 0.2, slip: async () => 0.01, context: async () => ({ zones: [], atr: PX * 0.002, bars: [] }) })
  Object.assign(R, { now: () => clock, sleep: P.sleep, busy: async () => false, take: async () => true, clean: async () => {} })
}
// una chiamata del controllo dopo l'altra: quella di prima ha finito e lascia il turno
const runPaper = async o => { const l = db.tables.wt_meta.find(r => r.key === 'liq:pv:follow'); if (l) l.value = { ...l.value, on: 0 }; return runLoop(o) }
const acc = () => { const a = db.tables.wt_meta.find(r => r.key === 'liq:pv:acc').value; return { ...a, pos: a.ps[0] || null } } // qui una posizione sola; più insieme in liquidity-titles.test.mjs
const rows = () => db.tables.wt_meta.filter(r => r.key.startsWith('liq:pv:tr:')).map(r => r.value)
const sec = s => T0 + s * 1000
// prezzo che passa per i punti [secondo, spostamento % a favore del lato]
const path = (side, pts) => t => { const s = (t - T0) / 1000; let i = pts.findIndex(p => p[0] >= s); if (i < 0) return PX * (1 + side * pts.at(-1)[1] / 100); if (!i) return PX * (1 + side * pts[0][1] / 100); const [a, x] = pts[i - 1], [b, y] = pts[i]; return PX * (1 + side * (x + (y - x) * (s - a) / (b - a)) / 100) }
const open = (side = 1, o = {}) => openPaper({ symbol: 'BTCUSDT', side, leverage: 10, margin: 200, ...o }).then(r => r.pos)
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`)

for (const side of [1, -1]) {
  const L = side > 0 ? 'long' : 'short'
  await test(`${L}: entra al prezzo del momento con slittamento, stop strutturale già messo, commissioni e margine giusti`, async () => {
    await setup(); const t = await open(side)
    near(t.entry, PX * (1 + side * 0.0001)); near(t.stop, PX * (1 - side * 0.003), 0.11); near(t.feeIn, t.qty * t.entry * FEE / 100); near(t.be, bePrice(side, t.entry, FEE, 0.01))
    assert.ok(t.qty * t.entry <= 2000 && t.qty * t.entry > 1990); assert.ok(side * (t.stop - t.liq) > 0); assert.equal(t.src, 'idea'); near(t.risk, -netAt(t, t.stop0))
  })
  await test(`${L}: supera il pareggio e torna: esce in pareggio, circa zero, non in perdita; avvisi con PROVA nel titolo`, async () => {
    await setup(path(side, [[0, 0], [30, 0.3], [90, -1]])); await open(side)
    const r = await runPaper({ maxMs: 200000 }), c = rows()[0]
    assert.equal(r.end, 'nessuna posizione'); assert.ok(['pareggio', 'seguito'].includes(c.how), c.how); assert.ok(c.pnl > -0.5 && c.pnl < c.risk * 0.3, c.pnl); assert.ok(c.be)
    assert.equal(notes.length, 2); assert.ok(notes.every(n => n.title.startsWith('PROVA')), JSON.stringify(notes)); assert.match(notes[0].title, /pareggio protetto/); assert.match(notes[1].title, /chiuso/)
    near(acc().net, c.pnl); assert.equal(acc().pos, null)
  })
  await test(`${L}: va subito contro: stop pieno, perdita di 1R`, async () => {
    await setup(path(side, [[0, 0], [60, -1]])); await open(side); await runPaper({ maxMs: 200000 })
    const c = rows()[0]; assert.equal(c.how, 'stop'); near(c.R, -1, 0.06); assert.ok(c.R <= -1 + 1e-6, 'mai meglio dello stop'); assert.equal(c.be, false); near(c.cash, c.fees * 0.3); assert.equal(notes.length, 1)
  })
  await test(`${L}: segue il guadagno, mai indietro, e chiude in utile`, async () => {
    await setup(path(side, [[0, 0], [120, 2], [150, 1.85], [180, 2.4], [240, 0]])); const t0 = await open(side), stops = [t0.stop]
    const sleep = P.sleep; P.sleep = async ms => { await sleep(ms); if (acc().pos) stops.push(acc().pos.stop) }
    await runPaper({ maxMs: 400000 }); const c = rows()[0]
    assert.ok(stops.every((s, i) => !i || side * (s - stops[i - 1]) >= 0)); assert.equal(c.how, 'seguito'); assert.ok(c.R > 3, c.R)
    near(c.exit, PX * (1 + side * 0.024) * (1 - side * 0.002) * (1 - side * 0.0001), 25); near(c.maxP, PX * (1 + side * 0.024), 1); assert.ok(c.maxGain > c.pnl)
  })
}
await test('tocco dello stop tra due letture: il minimo nuovo della candela lo fa scattare anche se il prezzo è già tornato su', async () => {
  await setup(t => ((t - T0) / 1000 === 10.5 ? PX * 0.99 : PX)); await open()
  clock = sec(-60); await setup(t => (t === sec(70) ? PX * 0.99 : PX)); await open(); P.sleep = async ms => { clock += ms; if (clock === sec(70)) clock += 500 }
  await runPaper({ maxMs: 150000 }); assert.equal(rows()[0]?.how, 'stop'); assert.equal(rows()[0].amb, true)
})
await test('quello che è successo nel minuto prima dell\'entrata non conta', async () => {
  await setup(t => (t < T0 + 20000 ? PX * 0.99 : PX)); clock = sec(30); await open(); const r = await runPaper({ maxMs: 20000 }); assert.equal(r.end, 'tempo finito'); assert.ok(acc().pos)
})
await test('stop trascinato: diventa manuale e l\'app non lo tocca più; allontanarlo si può e resta segnato', async () => {
  await setup(path(1, [[0, 0], [60, 1], [100, 1], [160, -0.8]])); const t = await open()
  let r = await movePaper(t.id, PX * 0.995); assert.equal(r.pos.stop, 49750); assert.ok(r.pos.manual && r.pos.widened)
  await runPaper({ maxMs: 90000 }); assert.equal(acc().pos.stop, 49750); assert.ok(acc().pos.auto.stop > acc().pos.be, 'il calcolo continua dietro le quinte'); assert.equal(notes.length, 0)
  await runPaper({ maxMs: 200000 }); const c = rows()[0]; assert.equal(c.how, 'stop'); assert.equal(c.moved, 1); assert.equal(c.widened, true); assert.ok(c.R < -1.4, c.R)
})
await test('stop trascinato: mai oltre il prezzo né oltre la liquidazione, il conto resta com\'era', async () => {
  for (const s of [1, -1]) {
    await setup(); const t = await open(s, { leverage: 50, margin: 100 })
    await assert.rejects(movePaper(t.id, PX * (1 + s * 0.001)), /prezzo attuale/); await assert.rejects(movePaper(t.id, PX * (1 - s * 0.03)), /liquidazione/); await assert.rejects(movePaper(t.id, 0), /valido/)
    assert.equal(acc().pos.stop, t.stop); assert.equal(acc().pos.manual, null)
  }
})
await test('spostare lo stop non fa contare un minimo di prima dello spostamento', async () => {
  await setup(path(1, [[0, 0], [5, -0.2], [10, 0.05], [200, 0.05]])); const t = await open(); await runPaper({ maxMs: 12000 })
  await movePaper(t.id, PX * 0.999); await runPaper({ maxMs: 20000 }); assert.ok(acc().pos, 'il minimo a −0,2% era di prima')
})
await test('torna automatico: vale il più favorevole tra il mio stop e quello calcolato', async () => {
  await setup(path(1, [[0, 0], [60, 1], [400, 1]])); let t = await open(); await movePaper(t.id, PX * 0.995); await runPaper({ maxMs: 90000 })
  const calc = acc().pos.auto.stop; let r = await autoPaper(t.id); assert.equal(r.pos.stop, calc); assert.equal(r.pos.manual, null)
  await movePaper(t.id, PX * 1.0095); r = await autoPaper(t.id); assert.equal(r.pos.stop, PX * 1.0095); await runPaper({ maxMs: 20000 }); assert.equal(acc().pos.stop, PX * 1.0095, 'il mio era più favorevole: resta')
})
await test('torna automatico con il calcolo già superato dal prezzo: non chiude, riparte da adesso', async () => {
  await setup(path(1, [[0, 0], [60, 1], [120, 0.05], [900, 0.05]])); const t = await open(); await movePaper(t.id, PX * 0.99); await runPaper({ maxMs: 130000 })
  assert.ok(acc().pos.auto.stop > PX * 1.005); const r = await autoPaper(t.id); assert.equal(r.closed, null); assert.equal(r.pos.stop, r.pos.stop0); await runPaper({ maxMs: 10000 }); assert.ok(acc().pos)
})
await test('chiusura a mano: prezzo di adesso, risultato nel conto; poi dice come sarebbe finita con lo stop', async () => {
  await setup(path(1, [[0, 0], [60, 0.5], [200, 3], [260, 2]])); const t = await open(); await runPaper({ maxMs: 60000 })
  const r = await closePaper(t.id); assert.equal(r.closed.how, 'me'); near(r.closed.exit, priceAt(clock) * 0.9999, 6); near(acc().net, r.closed.pnl); assert.equal(rows()[0].gh, 'open')
  await assert.rejects(closePaper(t.id), /non è più aperta/); assert.equal(rows().length, 1)
  clock = sec(120); await paperGhosts(); assert.equal(rows()[0].gh, 'open')
  clock = sec(600); await paperGhosts(); const g = rows()[0]; assert.equal(g.gh, 'done'); assert.equal(g.ghost.end.how, 'seguito'); assert.ok(g.ghost.end.R > g.R)
  near(acc().net, r.closed.pnl); const s = paperStats((await paperTrades()).trades); assert.equal(s.ghost.n, 1); near(s.ghost.stop, g.ghost.end.pnl)
})
await test('una posizione per titolo: il doppio tocco non apre due volte', async () => {
  await setup(); const r = await Promise.allSettled([open(1), open(-1), open(1)]); assert.equal(r.filter(x => x.status === 'fulfilled').length, 1); assert.match(r.find(x => x.reason).reason.message, /già una posizione/); assert.equal(acc().pos.side, r.findIndex(x => x.status === 'fulfilled') === 1 ? -1 : 1)
})
await test('app chiusa: il controllo va da solo, chiamata dopo chiamata, senza buchi e uno solo alla volta', async () => {
  await setup(path(1, [[0, 0], [700, 0.05], [900, 2], [1100, 0]])); await open()
  const a = await runPaper({ maxMs: 300000 }); assert.equal(a.end, 'tempo finito'); assert.equal((await runLoop({ maxMs: 1000 })).skipped, 'controllo già attivo')
  clock += 9000; await runLoop({ maxMs: 900000 }); const c = rows()[0]; assert.equal(c.how, 'seguito'); assert.equal(c.gaps, 0, 'nove secondi non sono un buco'); assert.ok(c.R > 3)
})
await test('controllo interrotto: recupera dalle candele da 1 minuto e conta il caso peggiore', async () => {
  // durante il buco scende sotto lo stop e poi vola: vale lo stop, non il guadagno
  await setup(path(1, [[0, 0], [30, 0], [400, -0.5], [900, 3]])); const t = await open(); await runPaper({ maxMs: 20000 }); clock = sec(1200); await runPaper({ maxMs: 5000 })
  let c = rows()[0]; assert.equal(c.how, 'stop'); near(c.exit, t.stop * 0.9999, 0.1); assert.ok(c.gaps >= 1); assert.ok(c.closedAt < sec(460) && c.closedAt > sec(200), 'ora vera dello stop')
  // nella stessa candela tocca il pareggio e lo stop: vale lo stop
  await setup(t => { const s = (t - T0) / 1000; return s === 130 ? PX * 1.01 : s === 140 ? PX * 0.99 : PX }); await open(); await runPaper({ maxMs: 20000 }); clock = sec(600); await runPaper({ maxMs: 5000 })
  c = rows()[0]; assert.equal(c.how, 'stop'); near(c.R, -1, 0.001)
  // buco senza tocchi: il guadagno del periodo si recupera e la posizione continua
  await setup(path(1, [[0, 0], [30, 0], [3000, 2], [9000, 2]])); await open(); await runPaper({ maxMs: 20000 }); clock = sec(3300); await runPaper({ maxMs: 5000 }); assert.ok(acc().pos.stop > PX * 1.016, acc().pos.stop)
})
await test('Bitunix non risponde per un po\': riprova e recupera', async () => {
  await setup(path(1, [[0, 0], [30, 0], [70, -0.5], [120, 0.5]])); await open(); broken = () => clock > sec(20) && clock < sec(150); const r = await runPaper({ maxMs: 200000 }); assert.ok(r.errors > 10); assert.equal(rows()[0].how, 'stop')
})
await test('salto oltre la liquidazione: si perde il margine e la commissione, non di più', async () => {
  for (const s of [1, -1]) {
    await setup(t => (t < T0 + 60000 ? PX : PX * (1 - s * 0.05))); const t = await open(s, { leverage: 50, margin: 100 }); await runPaper({ maxMs: 100000 })
    const c = rows()[0]; assert.equal(c.how, 'liquidato'); near(c.pnl, -t.margin - t.feeIn, 1e-6); near(c.exit, t.liq); near(c.cash, t.feeIn * 0.3)
  }
})
await test('funding: tariffa e orario veri; il long paga, lo short incassa, una volta sola', async () => {
  for (const s of [1, -1]) {
    await setup(); const t = await open(s); funding = [{ fundingTime: T0 - 90000, fundingRate: 9, markPrice: PX }, { fundingTime: T0, fundingRate: 9, markPrice: PX }, { fundingTime: T0 + 90000, fundingRate: 0.01, markPrice: PX }]; __reset(); await runPaper({ maxMs: 180000 })
    near(acc().pos.fund, -s * t.qty * PX * 0.0001); const r = await closePaper(t.id); near(r.closed.pnl, r.closed.gross - r.closed.fees + r.closed.fund); near(acc().fund, r.closed.fund)
  }
})
await test('numeri prima di entrare: margine consigliato per lo 0,4%, blocchi, saldo', async () => {
  await setup(); const p = await paperPlan('BTCUSDT'), m = { ...p, stop: p.stops[1].stop }, q = paperQuote({ side: 1, lev: 7 }, m)
  assert.equal(p.balance, PAPER_START); near(q.loss, 8, 0.1); near(q.lossPct, 0.4, 0.005); assert.equal(q.blocks.length, 0)
  near(paperQuote({ side: 1, lev: 7, margin: q.advice }, m).loss, q.loss)
  assert.match(paperQuote({ side: 1, lev: 7, margin: 5000 }, m).blocks.join(), /saldo/); assert.match(paperQuote({ side: 1, lev: 7, margin: 0.01 }, m).blocks.join(), /minimo/); assert.match(paperQuote({ side: 1, lev: 300, margin: 10 }, m).blocks.join(), /massimo/)
  assert.ok(paperQuote({ side: 1, lev: 7, margin: q.advice * 2 }, m).over); await assert.rejects(open(1, { margin: 5000 }), /saldo/); assert.equal(acc().pos, null)
  assert.equal((await openPaper({ symbol: 'BTCUSDT', side: 1, seen: PX * 0.99 })).changed, true); assert.equal(acc().pos, null)
})
await test('da un segnale: stop del segnale e segno nello storico; dal lato opposto è un\'idea mia', async () => {
  const sg = { id: 'S1', symbol: 'BTCUSDT', tf: '5m', side: 1, kind: 'sweep', grade: 'A', at: T0 - 60000, t: T0 - 360000, entry: PX, stop: PX * 0.996, targets: [{ p: PX * 1.01 }], outcome: null }
  await setup(); await setMeta('liq:sig:S1', sg); let t = await open(1, { sigId: 'S1' }); assert.equal(t.stop, PX * 0.996); assert.equal(t.src, 'segnale'); assert.equal(t.sig.kind, 'sweep')
  await setup(); await setMeta('liq:sig:S1', sg); t = await open(-1, { sigId: 'S1' }); assert.equal(t.src, 'idea'); assert.equal(t.sig, null)
})
await test('ricomincia da 2000: serve la conferma e nessuna posizione aperta; la prova vecchia resta leggibile', async () => {
  await setup(path(1, [[0, 0], [60, -1]])); const t = await open(); await assert.rejects(resetPaper(true), /Chiudi prima/); await runPaper({ maxMs: 100000 }); const run = acc().run, lost = acc().net
  await assert.rejects(resetPaper(false), /conferma/); assert.equal(acc().net, lost); clock += 1000; await resetPaper(true)
  const v = await paperView(); assert.equal(v.balance, 2000); assert.equal(v.old.length, 1); near(v.old[0].net, lost); assert.equal((await paperTrades()).trades.length, 0); assert.equal((await paperTrades(run)).trades[0].id, t.id)
})
await test('statistiche: totali che tornano, vinti pari persi, calo massimo, curva', () => {
  const mk = (id, pnl, o = {}) => ({ id, closedAt: id, openedAt: id - 1, gross: pnl + 2, fees: 2, fund: 0, pnl, cash: 0.6, R: pnl / 8, how: 'stop', src: 'idea', moved: 0, ...o })
  const s = paperStats([mk(1, 40), mk(2, -8), mk(3, -8, { src: 'segnale', moved: 1 }), mk(4, 0.1, { how: 'me', ghost: { end: { pnl: 5 } } })])
  assert.equal(s.n, 4); near(s.net, 24.1); near(s.gross - s.fees + s.fund, s.net); near(s.cash, 2.4); near(s.win + s.even + s.lose, 100); near(s.dd, 16); near(s.ddPct, 16 / 2040 * 100); assert.deepEqual(s.curve.map(x => Math.round(x.v)), [2000, 2040, 2032, 2024, 2024]); assert.equal(s.groups.sig.n, 1); assert.equal(s.groups.hand.n, 1); assert.equal(s.groups.me.n, 1); near(s.ghost.stop, 5)
})
await test('cashback dei segnali in R: 30% delle commissioni, a parte', () => { const c = cashbackR({ entry: 100, stop: 99 }); near(c, 0.3 * 0.12 / (1 + 199 * 0.0007), 1e-9); assert.equal(cashbackR({}), null) })

await test('etichette del grafico: mai sovrapposte, nemmeno tutte sullo stesso prezzo o fuori scala', () => {
  for (const H of [150, 300, 500]) for (let ny = -40; ny < H + 40; ny += 7) for (const ys of [[ny, ny, ny, ny], [ny + 5, ny - 5, ny + 12, ny + 30], [-900, -50, 2, H + 80], [H, H - 3, H - 9, H + 200], [0, 1, 2, 3]]) {
    const b = ny > 0 && ny < H ? { top: ny - 10, bottom: ny + 27 } : null, l = Object.values(layoutTags(ys.map((y, i) => ({ id: i, y })), b, H)).sort((x, z) => x.y - z.y)
    l.forEach((x, i) => { assert.ok(x.y >= TAG_H / 2 - 1e-6 && x.y <= H - TAG_H / 2 + 1e-6, `fuori ${H} ${ny} ${x.y}`); if (i) assert.ok(x.y - l[i - 1].y >= TAG_H - 1e-6); if (b) assert.ok(x.y + TAG_H / 2 <= Math.max(0, b.top) + 1e-6 || x.y - TAG_H / 2 >= Math.min(H, b.bottom) - 1e-6, 'copre il prezzo') })
  }
})

// ---------- Mai un ordine vero ----------
await test('NESSUN ORDINE VERO: un giro completo con chiavi e LIVE_TRADING accesi fa solo letture pubbliche, senza firma', async () => {
  await setup(path(1, [[0, 0], [60, 1], [100, 1], [700, 0]])); const t = await open(1, { leverage: 20, margin: 500 }); await movePaper(t.id, PX * 0.996); await runPaper({ maxMs: 60000 }); await autoPaper(t.id); await runPaper({ maxMs: 900000 })
  clock += 1000; const u = await open(-1); await closePaper(u.id); clock += 300000; await paperGhosts(); await resetPaper(true); await paperView()
  assert.ok(net.length > 50)
  for (const c of net) { assert.equal(c.method, 'GET'); assert.match(c.path, /^\/api\/v1\/futures\/(market\/|position\/get_position_tiers)/); assert.ok(!Object.keys(c.headers).some(h => /sign|api-key/i.test(h)), 'richiesta firmata') }
  assert.equal(db.tables.wt_positions.length, 0); assert.equal(await getMeta('liq:pos'), null)
  assert.ok(db.tables.wt_meta.every(r => r.key === 'pairs' || r.key.startsWith('liq:pv:')), 'scrive solo le sue righe: ' + db.tables.wt_meta.map(r => r.key))
})
await test('NESSUN ORDINE VERO: il codice della Prova non raggiunge le funzioni che inviano ordini', () => {
  const PUBLIC = ['klines', 'bookNow', 'tickers', 'positionTiers', 'fundingHistory', 'tradingPairs'], root = new URL('../', import.meta.url), seen = new Set()
  const walk = url => {
    if (seen.has(url.href) || !existsSync(url)) return
    seen.add(url.href); const s = readFileSync(url, 'utf8')
    if (/\/server\/(rate|db)\.js$/.test(url.pathname)) return // solo database e turni
    assert.ok(!/import\(|import \* as/.test(s), `${url.pathname}: solo importazioni con nome`)
    for (const [, names, from] of s.matchAll(/import\s*\{([^}]*)\}\s*from\s*'(\.[^']+)'/g)) {
      assert.ok(!/liquidity-orders|liquidity-follow|liquidity-auto|liquidity\.js'?$|\/live\.js|exchanges|strategy|fast/.test(from) || !new URL(from, url).pathname.includes('/server/'), `${url.pathname} importa ${from}`)
      if (/\/bitunix\.js$/.test(from)) { for (const n of names.split(',').map(x => x.trim().split(' as ')[0]).filter(Boolean)) assert.ok(PUBLIC.includes(n), `${n} non è un dato pubblico`); continue }
      walk(new URL(from, url))
    }
  }
  walk(new URL('server/liquidity-paper.js', root)); assert.ok(seen.size >= 6)
  // la pagina della Prova chiama solo le sue rotte
  const ui = new URL('src/components/LiqProva.jsx', root), calls = [...readFileSync(ui, 'utf8').matchAll(/(?:post|get)\(\s*[`'"]([^`'"$?]+)/g)].map(m => m[1])
  assert.ok(calls.length); assert.ok(calls.every(c => c.startsWith('/api/liq/prova') || c === '/api/liq/chart'), calls.join())
})
for (const [s, n] of results) console.log(s.padEnd(7), n)
const bad = results.filter(r => r[0] !== 'OK').length; console.log(bad ? `${bad} ERRORI` : `${results.length} prove superate`); process.exit(bad ? 1 : 0)
