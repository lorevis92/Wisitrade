// Prove delle notifiche (node tests/push.test.mjs): invio, esiti, iscrizioni. Nessuna chiamata vera.
import assert from 'node:assert/strict'
import webpush from 'web-push'
import { fakeDb } from './fakes.mjs'
const results = []
const test = async (n, fn) => { try { await fn(); results.push(['OK', n]) } catch (e) { results.push(['ERRORE', `${n} · ${e.stack?.split('\n').slice(0, 3).join(' ')}`]) } }
const { __setDb, getMeta } = await import('../server/db.js')
const U = await import('../server/push.js')
const vk = webpush.generateVAPIDKeys(); process.env.VAPID_PUBLIC_KEY = vk.publicKey; process.env.VAPID_PRIVATE_KEY = vk.privateKey
const ep = n => `https://fcm.googleapis.com/fcm/send/${n}`, subOf = n => ({ endpoint: ep(n), keys: { p256dh: 'p', auth: 'a' } })
const row = (n, on) => ({ id: U.subId(ep(n)), endpoint: ep(n), p256dh: 'p', auth: 'a', trade_alerts: on, created_at: 1, last_seen: 1 })
let D, sent, fail
const reset = (subs = [], meta = []) => { D = fakeDb({ wt_subs: subs, wt_meta: meta }); __setDb(D.client); sent = []; fail = null; U.P.wait = async () => {}; U.P.send = async (s, b, o) => { sent.push({ to: s.endpoint, b: JSON.parse(b), o }); const f = fail?.(s, sent.length); if (f) throw f; return { statusCode: 201 } } }
const err = (statusCode, body) => Object.assign(new Error('x'), { statusCode, body })

await test('contatto VAPID: email senza mailto: corretta (causa vera), resto sostituito, libreria soddisfatta', () => {
  assert.equal(U.vapidSubject('io@esempio.it'), 'mailto:io@esempio.it'); assert.equal(U.vapidSubject(' "io@esempio.it" '), 'mailto:io@esempio.it')
  assert.equal(U.vapidSubject('mailto:io@esempio.it'), 'mailto:io@esempio.it'); assert.equal(U.vapidSubject('https://wisiverse.com'), 'https://wisiverse.com')
  for (const x of ['', undefined, 'ciao', 'http://x']) assert.match(U.vapidSubject(x), /^mailto:/)
  assert.throws(() => webpush.setVapidDetails('io@esempio.it', vk.publicKey, vk.privateKey)); webpush.setVapidDetails(U.vapidSubject('io@esempio.it'), vk.publicKey, vk.privateKey)
})
await test('un solo interruttore: operazioni e Liquidità agli stessi dispositivi, anche quelli iscritti prima solo a Liquidità', async () => {
  reset([row('a', true), row('b', false), row('c', false)], [{ key: 'liq:devices', value: { [U.subId(ep('b'))]: 1 } }])
  assert.equal((await U.notifyTrades([{ title: 't', body: 'b', tag: 'x' }])).sent, 2); assert.deepEqual(sent.map(x => x.to).sort(), [ep('a'), ep('b')])
})
await test('ogni esito resta salvato, con il motivo; un errore passeggero si riprova una volta', async () => {
  reset([row('a', true)]); fail = () => err(403, 'the VAPID credentials do not correspond')
  const r = await U.notifyAll([{ title: 'uno' }]); assert.deepEqual([r.sent, r.failed, sent.length], [0, 1, 1])
  let st = await U.pushStatus(ep('a')); assert.equal(st.last.ok, false); assert.match(st.last.why, /chiave diversa.*VAPID/); assert.equal(st.renew, true)
  sent = []; fail = (s, n) => (n === 1 ? err(503) : null); await U.notifyAll([{ title: 'due' }]); assert.equal(sent.length, 2)
  st = await U.pushStatus(ep('a')); assert.deepEqual([st.last.title, st.last.ok, st.renew], ['due', true, false])
})
await test('iscrizione scaduta (410): tolta dal server, l\'app deve rifarla', async () => {
  reset([row('a', true)]); fail = () => err(410); await U.notifyAll([{ title: 'x' }])
  assert.equal(D.tables.wt_subs.length, 0); assert.equal((await U.pushStatus(ep('a'))).renew, true)
})
await test('chi avvisa non riceve mai errori: chiavi mancanti o database guasto', async () => {
  reset([row('a', true)]); const k = process.env.VAPID_PRIVATE_KEY; delete process.env.VAPID_PRIVATE_KEY
  assert.equal((await U.notifyAll([{ title: 'x' }])).failed, 1); assert.match((await U.pushStatus(ep('a'))).last.why, /mancanti/); process.env.VAPID_PRIVATE_KEY = k
  __setDb({ from() { throw new Error('giù') } }); const e0 = console.error; console.error = () => {}; assert.equal((await U.notifyAll([{ title: 'x' }])).sent, 0); console.error = e0
})
await test('iscrizione: accesa con il codice; il rinnovo del browser eredita solo da una già accesa', async () => {
  reset(); assert.equal((await U.subscribe({ subscription: subOf('z') }, false)).on, false)
  await U.subscribe({ subscription: subOf('a') }, true); const r = await U.subscribe({ subscription: subOf('b'), old: ep('a') }, false)
  assert.equal(r.on, true); assert.deepEqual(D.tables.wt_subs.map(x => x.endpoint).sort(), [ep('b'), ep('z')])
  const c = D.tables.wt_subs.find(x => x.endpoint === ep('b')).created_at; await U.subscribe({ subscription: subOf('b') }, true); assert.equal(D.tables.wt_subs.find(x => x.endpoint === ep('b')).created_at, c)
})
await test('prova notifica: stesso percorso, e conferma del telefono una volta sola', async () => {
  reset([row('a', true)]); const st = await U.testPush(ep('a')); assert.equal(st.last.ok, true); assert.equal(st.last.ack, null)
  const code = sent[0].b.ack; assert.equal((await U.ackPush('x')).ok, false); assert.equal((await U.ackPush(code)).ok, true); assert.equal((await U.ackPush(code)).ok, false)
  assert.ok((await U.pushStatus(ep('a'))).last.ack); assert.equal((await getMeta(`push:dev:${U.subId(ep('a'))}`)).hist.length, 1)
})
for (const [s, n] of results) console.log(s, n)
console.log(`\n${results.filter(r => r[0] === 'OK').length} passate, ${results.filter(r => r[0] !== 'OK').length} fallite`)
process.exit(results.some(r => r[0] !== 'OK') ? 1 : 0)
