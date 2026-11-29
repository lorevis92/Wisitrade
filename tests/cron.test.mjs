// Prove delle rotte cron e della funzione API (node tests/cron.test.mjs): api/index.js si carica, /api/cron/tick e
// /api/cron/fast rispondono (con la chiave giusta, 401 senza), le rotte che non esistono rispondono 404.
// Nessuna chiamata vera: exchange finti via fetch (risposte vuote), database in memoria con tutti i conti spenti.
import assert from 'node:assert/strict'
import { nyTs } from '../shared/time.js'
import { fakeDb } from './fakes.mjs'

const results = []
const test = async (name, fn) => { try { await fn(); results.push(['OK', name]) } catch (e) { results.push(['ERRORE', `${name} · ${e.stack?.split('\n').slice(0, 3).join(' ')}`]) } }

process.env.CRON_SECRET = 'cron-finto'; process.env.ADMIN_TOKEN = 'admin-finto'
const fetched = []
const realFetch = globalThis.fetch, realNow = Date.now
globalThis.fetch = async url => {
  const u = new URL(String(url)); fetched.push(u.host + u.pathname)
  const body = u.host.includes('bitget') ? { code: '00000', msg: 'success', data: [] } : { code: 0, msg: 'Success', data: [] }
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
}
const { __setDb } = await import('../server/db.js')
const D = fakeDb({
  wt_accounts: ['paper', 'live', 'paper:bitget', 'live:bitget'].map(mode => ({ mode, enabled: false, balance: 300, start_balance: 300, updated_at: 0, settings: {} })),
  wt_meta: [], wt_positions: [], wt_prep: [], wt_subs: [],
})
__setDb(D.client)
const { default: handler } = await import('../api/index.js')

// richiesta e risposta come le passa Vercel
async function call(path, { method = 'GET', key = null, body = null } = {}) {
  const [p0, qs] = path.replace(/^\/api\//, '').split('?')
  const req = { method, url: `/api/index?route=${p0}${qs ? `&${qs}` : ''}`, headers: { host: 'localhost', ...(key ? { authorization: `Bearer ${key}` } : {}) }, body }
  const res = { statusCode: 200, headers: {}, out: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v }, status(c) { this.statusCode = c; return this }, send(x) { this.out = x; return this },
    write() {}, end() {}, on() {} }
  await handler(req, res)
  return { status: res.statusCode, json: res.out ? JSON.parse(res.out) : null, headers: res.headers }
}

try {
  // giorno di borsa a mezzogiorno di New York (fuori dalla finestra d'entrata, niente archivio)
  const NOON = nyTs('2026-11-24', 12 * 60 + 3, 0)
  Date.now = () => NOON

  await test('/api/health risponde', async () => {
    const r = await call('/api/health')
    assert.equal(r.status, 200); assert.equal(r.json.ok, true)
  })

  await test('/api/cron/tick senza chiave: 401, nessun lavoro', async () => {
    const r = await call('/api/cron/tick')
    assert.equal(r.status, 401)
    assert.ok(!D.tables.wt_meta.some(m => m.key === 'last:tick'))
  })

  await test('/api/cron/tick con la chiave: 200, controllo completo e last:tick salvato', async () => {
    const r = await call('/api/cron/tick', { key: 'cron-finto' })
    assert.equal(r.status, 200, JSON.stringify(r.json))
    assert.ok(r.json.ny?.startsWith('2026-11-24 12:03'), JSON.stringify(r.json))
    assert.ok(typeof r.json.ms === 'number')
    assert.ok('strategy' in r.json && !r.json.strategy?.error, JSON.stringify(r.json.strategy))
    assert.equal(r.json.strategySymbols, 0)
    assert.deepEqual(Object.keys(r.json).sort(), ['ms', 'ny', 'strategy', 'strategyMs', 'strategySymbols'])
    const last = D.tables.wt_meta.find(m => m.key === 'last:tick')?.value
    assert.ok(last && last.at === NOON)
    assert.equal(D.tables.wt_meta.find(m => m.key === 'lock:tick')?.value.at, 0) // blocco rilasciato
    assert.equal(r.headers['cache-control'], 'no-store')
  })

  await test('/api/cron/fast senza chiave: 401', async () => {
    assert.equal((await call('/api/cron/fast')).status, 401)
  })

  await test('/api/cron/fast con la chiave: risponde subito { started } e il lavoro in background termina (domenica: borsa chiusa)', async () => {
    Date.now = () => nyTs('2026-11-29', 9 * 60 + 29, 0)
    const r = await call('/api/cron/fast', { key: 'cron-finto' })
    assert.equal(r.status, 200); assert.equal(r.json.started, true)
    for (let i = 0; i < 100 && !D.tables.wt_meta.some(m => m.key === 'fast:runs:2026-11-29'); i++) await new Promise(ok => setTimeout(ok, 20))
    const last = D.tables.wt_meta.find(m => m.key === 'last:fast')?.value
    assert.ok(last, 'last:fast non salvato'); assert.equal(last.skipped, 'borsa chiusa')
    assert.ok(D.tables.wt_meta.some(m => m.key === 'fast:runs:2026-11-29'))
  })

  await test('rotte che non esistono: 404 (anche /api/cron/context, il vecchio cron tolto)', async () => {
    for (const p of ['/api/cron/context', '/api/non-esiste']) assert.equal((await call(p, { key: 'admin-finto' })).status, 404, p)
  })

  await test('rotte della strategia: rispondono (codice di controllo richiesto)', async () => {
    Date.now = realNow
    assert.equal((await call('/api/strategy?mode=paper&ex=bitunix')).status, 401)
    const r = await call('/api/strategy?mode=paper&ex=bitunix', { key: 'admin-finto' })
    assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.mode, 'paper')
    assert.equal((await call('/api/admin/check', { key: 'admin-finto' })).status, 200)
    assert.equal((await call('/api/push/key')).status, 200)
  })
} finally {
  globalThis.fetch = realFetch
  Date.now = realNow
}

for (const [r, n] of results) console.log(r.padEnd(7), n)
const bad = results.filter(r => r[0] !== 'OK').length
console.log(`\n${results.length - bad} prove superate${bad ? `, ${bad} fallite` : ''}`)
process.exit(bad ? 1 : 0)
