// Il giro vero, con database, Bitunix e notifiche finti: chi avvisa, chi no e il motivo scritto nel segnale. node tests/liquidity-notices.test.mjs
import assert from 'node:assert/strict'
import { fakeDb, fakeBitunix } from './fakes.mjs'
import { __setDb } from '../server/db.js'
import * as U from '../server/push.js'
import { advance, cleanWatch } from '../shared/liquidity.js'
import { runLiquidity } from '../server/liquidity.js'
process.env.VAPID_PUBLIC_KEY ||= 'x'; process.env.VAPID_PRIVATE_KEY ||= 'y'; delete globalThis.WebSocket
const M5 = 300000
// range tra 100 e 102, poi sweep sotto e candela di conferma appena chiusa
function make() {
  const end = Math.floor(Date.now() / M5) * M5, b = []
  let prev = 100.2
  const add = (o, h, l, c, v = 100) => b.push({ o, h, l, c, v })
  for (let i = 0; i < 80; i++) { const c = 101 + (i % 2 ? -0.62 : 0.06); add(prev, Math.max(prev, c) + 0.25, Math.min(prev, c) - 0.25, c); prev = c }
  for (let i = 0; i < 109; i++) { const c = [100.2, 100.6, 101, 101.4, 101.8, 101.5, 101.1, 100.7, 100.3][i % 9]; add(prev, Math.max(prev, c) + 0.12, Math.min(prev, c) - 0.12, c); prev = c }
  add(100.2, 100.3, 98.9, 100.4, 260); add(100.4, 100.95, 100.3, 100.9, 120)
  b.forEach((x, i) => { x.t = end - (b.length - i) * M5; x.h = Math.max(x.h, x.o, x.c); x.l = Math.min(x.l, x.o, x.c) })
  return b
}
let sent = []
U.P.send = async (s, body) => { sent.push(JSON.parse(body)); return { statusCode: 201 } }; U.P.wait = async () => {}
async function giro(watch, { sub = true } = {}) {
  sent = []
  const bars = make(), eng = advance(null, bars.slice(0, -1), { tf: '5m' }).state
  fakeBitunix({ prices: { BTCUSDT: 100.9 }, available: 1000 })
  const base = globalThis.fetch
  globalThis.fetch = async (u, i) => { const x = new URL(u); if (!x.pathname.endsWith('/market/kline')) return base(u, i); const e = Number(x.searchParams.get('endTime')) || Infinity, l = x.searchParams.get('interval') === '5m' ? bars.filter(b => b.t <= e) : []; return new Response(JSON.stringify({ code: 0, data: [...l].reverse().slice(0, 200).map(b => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, baseVol: b.v, quoteVol: b.v })) })) }
  const D = fakeDb({ wt_subs: sub ? [{ id: 'a'.repeat(24), endpoint: 'https://p/a', p256dh: 'k', auth: 'k', trade_alerts: true, created_at: 1 }] : [], wt_meta: [
    { key: 'pairs', value: { at: Date.now(), list: [{ symbol: 'BTCUSDT', maxLeverage: 100, basePrecision: 4, minQty: 0.0001, quotePrecision: 1, api: true }] } },
    { key: 'liq:list', value: { v: 1 } }, { key: 'liq:watch', value: { BTCUSDT: cleanWatch(watch) } }, { key: 'liq:state:BTCUSDT', value: { eng, open: [], warm: [], at: 1 } }] })
  __setDb(D.client)
  const r = await runLiquidity(), g = D.tables.wt_meta.filter(x => x.key.startsWith('liq:sig:')).map(x => x.value)
  assert.equal(g.length, 1, `un segnale: ${JSON.stringify(r)}`)
  return { g: g[0], sent: sent.filter(x => x.title.startsWith('BTC')) }
}
const all = { minGrade: 'C' }
let r = await giro(all); assert.deepEqual(r.g.nt, []); assert.equal(r.sent.length, 1) // ammesso: parte una notifica
const kind = r.g.kind, kinds = ['sweep', 'falso', 'breakout', 'retest', 'bilaterale'].filter(k => k !== kind)
r = await giro({ ...all, kinds }); assert.deepEqual(r.g.nt, ['tipo']); assert.equal(r.sent.length, 0) // filtrato: registrato con il motivo, niente notifica
r = await giro({ ...all, alerts: false }); assert.deepEqual(r.g.nt, ['off']); assert.equal(r.sent.length, 0)
r = await giro(all, { sub: false }); assert.deepEqual(r.g.nt, ['invio']); assert.equal(r.sent.length, 0) // nessun dispositivo iscritto
console.log('giro e motivi: ok'); process.exit(0)
