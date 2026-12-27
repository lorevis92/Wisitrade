// Prove del motore della sezione Liquidità (shared/liquidity.js) su candele disegnate apposta: nessuno storico, nessun backtest.
// node tests/liquidity-engine.test.mjs
import assert from 'node:assert/strict'
import { advance, netRR, cleanLiqSettings, cleanWatch, followOutcome, settleSignal, wantsSignal, planFor, roundStep, KIND_LIST } from '../shared/liquidity.js'

let n = 0
const test = (name, fn) => { fn(); n++; console.log('ok', name) }
const T0 = Date.UTC(2026, 10, 25, 2, 0), M5 = 300000
// candele mosse prima, poi un range 100–102 (oscillazione regolare con candele corte)
export function scene(extra = [], flip = false) {
  const b = []
  const add = (o, h, l, c, v = 100) => b.push({ t: T0 + b.length * M5, o, h, l, c, v })
  let p = 97.3
  for (let i = 0; i < 80; i++) { const d = i % 2 ? -0.62 : 0.68; add(p, Math.max(p, p + d) + 0.25, Math.min(p, p + d) - 0.25, p + d); p += d }
  const wave = [100.2, 100.6, 101, 101.4, 101.8, 101.5, 101.1, 100.7, 100.3]
  let prev = p
  for (let i = 0; i < 64; i++) { const c = wave[i % 9]; add(prev, Math.max(prev, c) + 0.12, Math.min(prev, c) - 0.12, c); prev = c }
  for (const [o, h, l, c, v] of extra) add(o, h, l, c, v)
  return flip ? b.map(x => ({ t: x.t, o: 202 - x.o, h: 202 - x.l, l: 202 - x.h, c: 202 - x.c, v: x.v })) : b
}
const base = scene(), last = base.at(-1).c // 100.2
const run = extra => {
  const first = advance(null, base)
  const all = scene(extra)
  const out = { signals: [], infos: [] }
  let st = first.state
  for (let i = base.length + 1; i <= all.length; i++) { const r = advance(st, all.slice(0, i)); st = r.state; out.signals.push(...r.signals); out.infos.push(...r.infos) } // una candela alla volta, come dal vivo
  return { ...out, state: st, first }
}

test('range riconosciuto con bordi giusti, una volta sola', () => {
  const r = advance(null, base)
  assert.ok(r.state.range, 'nessun range'); assert.ok(r.state.range.top.hi > 101.7 && r.state.range.top.hi < 102.2, JSON.stringify(r.state.range)); assert.ok(r.state.range.bot.lo > 99.8 && r.state.range.bot.lo < 100.3)
  assert.equal(r.infos.filter(x => x.type === 'range').length, 1)
  const again = advance(r.state, base); assert.equal(again.infos.length + again.signals.length, 0)
})
const sweepDn = [[last, 100.3, 98.9, 100.4, 260], [100.4, 100.95, 100.3, 100.9, 120]]
test('sweep con rifiuto: segnale solo alla candela di conferma, stop oltre la coda, target prima del bordo opposto', () => {
  const one = run(sweepDn.slice(0, 1)); assert.equal(one.signals.length, 0); assert.equal(one.infos.filter(x => x.type === 'sweep').length, 1)
  const { signals } = run(sweepDn)
  assert.equal(signals.length, 1); const s = signals[0]
  assert.equal(s.kind, 'sweep'); assert.equal(s.side, 1); assert.equal(s.truth, 'falsa'); assert.ok(!s.warm)
  assert.ok(s.stop < 98.9 && s.stop > 98.5, s.stop); assert.ok(s.targets[0].p < 102 && s.targets[0].p > 101.4, s.targets[0].p); assert.ok(s.why.length >= 5)
})
test('coda senza conferma: nessun segnale, setup annullato', () => {
  const r = run([sweepDn[0], [100.4, 100.45, 99.9, 100, 90]])
  assert.equal(r.signals.length, 0); assert.ok(r.infos.some(x => x.type === 'annullato'))
})
test('falso breakout: chiude fuori, rientra, conferma', () => {
  const r = run([[last, 100.7, 100.1, 100.6], [100.6, 101.2, 100.5, 101.1], [101.1, 101.8, 101, 101.7], [101.7, 102.7, 101.6, 102.5], [102.5, 102.6, 101.3, 101.4], [101.4, 101.45, 100.8, 100.9]])
  assert.deepEqual(r.signals.map(s => [s.kind, s.side]), [['falso', -1]]); assert.ok(r.signals[0].stop > 102.7); assert.ok(r.state.range, 'il range è ancora vivo')
})
const up = [[last, 101.2, 100.1, 101.1], [101.1, 101.8, 101, 101.7], [101.7, 102.8, 101.6, 102.7, 300], [102.7, 103.4, 102.6, 103.3, 250]]
test('breakout accettato: chiusura fuori e candela dopo fuori; il range finisce; poi retest', () => {
  const r = run(up)
  assert.deepEqual(r.signals.map(s => [s.kind, s.side, s.truth]), [['breakout', 1, 'vera']]); assert.equal(r.state.range, null); assert.ok(r.signals[0].stop < 102)
  const t = run([...up, [103.3, 103.35, 102.5, 102.6], [102.6, 102.7, 101.95, 102.3], [102.3, 103, 102.2, 102.9]])
  assert.deepEqual(t.signals.map(s => s.kind), ['breakout', 'retest']); assert.ok(t.signals[1].stop < 101.95)
})
test('sweep bilaterale: presi i due lati, poi accettata una direzione', () => {
  const r = run([...sweepDn, [100.9, 101.6, 100.8, 101.5], [101.5, 103, 101.4, 101.5], [101.5, 101.55, 100.9, 101], [101, 101.05, 100.2, 100.3], [100.3, 100.35, 99.1, 99.2, 300], [99.2, 99.25, 98.4, 98.5, 300]])
  assert.equal(r.signals.at(-1).kind, 'bilaterale'); assert.equal(r.signals.at(-1).side, -1); assert.ok(r.signals.some(s => s.kind === 'sweep' && s.side === -1 && s.note))
})
test('centro del range: nessun segnale', () => assert.equal(run([[last, 100.7, 100.1, 100.6], [100.6, 101.1, 100.5, 101], [101, 101.1, 100.8, 100.9], [100.9, 101.2, 100.85, 101.1]]).signals.length, 0))
test('specchio: le stesse regole valgono per lo short', () => {
  const f = scene([], true), all = scene(sweepDn, true)
  const r = advance(advance(null, f).state, all); assert.deepEqual(r.signals.map(s => [s.kind, s.side]), [['sweep', -1]])
})
test('livello disegnato a mano: sorvegliato e assorbito dal bordo; range a mano al posto di quello automatico', () => {
  const at = base[100].t, manual = [{ id: 'm1', type: 'range', top: 102, bottom: 100, at }]
  const st = advance(null, base, { manual }); assert.equal(st.state.range, null); assert.ok(st.ranges[0].manual)
  const r = advance(st.state, scene(sweepDn), { manual }); assert.equal(r.signals[0]?.kind, 'sweep')
})
test('segnale finito: candele chiuse, candela in corso, prezzo attuale, scadenza; l\'originale non cambia', () => {
  const s = run(sweepDn).signals[0], t = s.t, tp = s.targets[0].p, now = t + 2 * M5, flat = { t: t + M5, o: 101, h: 101.1, l: 100.9, c: 101 }
  const st = o => settleSignal(s, { tf: '5m', now, price: 101, ...o })
  assert.ok(!st({}).outcome); assert.equal(st({ price: s.stop }).outcome, 'stop'); assert.equal(st({ price: s.stop }).R, -1)
  assert.equal(st({ price: tp }).outcome, 'target'); assert.equal(st({ price: tp }).R, s.rr)
  assert.equal(st({ bars: [{ ...flat, h: tp + 1 }] }).outcome, 'target', 'toccato in una candela chiusa, anche se il prezzo è tornato indietro')
  const open = st({ bars: [flat], live: { ...flat, t: t + 2 * M5 } }); assert.ok(!open.outcome); assert.equal(open.checkedT, t + M5, 'la candela in corso si rilegge da chiusa')
  assert.equal(st({ bars: [flat], live: { ...flat, t: t + 2 * M5, l: s.stop - 0.1 } }).outcome, 'stop')
  assert.equal(st({ now: t + 49 * 3600000 }).outcome, 'scaduto'); assert.ok(!s.outcome && !s.checkedT); const done = { ...s, outcome: 'target', R: 2 }; assert.equal(settleSignal(done, { price: s.stop }), done)
})
test('R:R netto, esito, impostazioni, filtri', () => {
  assert.ok(Math.abs(netRR(100, 99, 102) - (2 - 0.1414) / (1 + 0.1393)) < 0.01); assert.equal(netRR(100, 101, 102), null)
  const s = run(sweepDn).signals[0], t = s.t
  const hit = followOutcome({ ...s }, [{ t: t + M5, o: 101, h: 105, l: 90, c: 100 }], '5m'); assert.equal(hit.outcome, 'stop'); assert.equal(hit.R, -1)
  assert.equal(followOutcome({ ...s }, [{ t: t + M5, o: 101, h: 105, l: 100.5, c: 104 }], '5m').outcome, 'target')
  assert.equal(cleanLiqSettings({ riskPct: 99, minRR: '2' }).riskPct, 0.4); assert.equal(cleanLiqSettings({ minRR: '2' }).minRR, 2)
  const w = cleanWatch({ kinds: ['sweep', 'x'], minGrade: 'B', manual: [{ type: 'range', top: 1, bottom: 2 }, { type: 'level', p: 5 }] })
  assert.deepEqual(w.kinds, ['sweep']); assert.equal(w.manual.length, 1); assert.ok(!w.sweep && !w.cancel)
  assert.ok(!wantsSignal(w, { kind: 'sweep', grade: 'C', good: true })); assert.ok(wantsSignal({ ...w, minGrade: 'C' }, { kind: 'sweep', grade: 'C', good: false })); assert.ok(!wantsSignal({ ...w, minGrade: 'C', onlyGood: true }, { kind: 'sweep', grade: 'A', good: false }))
  assert.equal(roundStep(49400), 500); assert.equal(KIND_LIST.length, 5)
  const r = advance(null, base); for (const side of [1, -1]) { const p = planFor({ zones: r.zones, atr: r.atr, side, price: 101 }); assert.ok(side * (101 - p.stop) > 0 && side * (p.targets[0].p - 101) > 0) }
})
console.log(`\n${n} prove superate`)
