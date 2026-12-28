// Notifiche Web Push (VAPID) con la libreria web-push. Un solo interruttore: ogni dispositivo iscritto con il codice di controllo
// riceve operazioni della strategia e avvisi di Liquidità. L'esito di ogni invio resta in wt_meta `push:dev:<id>` (ultimi 12) e si
// vede nell'app; il telefono conferma quando la notifica è comparsa (`ack`, da public/sw.js). Qui niente lancia errori verso chi
// avvisa: una notifica che non parte non deve mai fermare la strategia o la sorveglianza.
import crypto from 'node:crypto'
import webpush from 'web-push'
import { db, q, getMeta, setMeta } from './db.js'

const LOG = 'push:dev:', KEEP = 12
export const P = { send: (sub, body, opt) => webpush.sendNotification(sub, body, opt), wait: ms => new Promise(r => setTimeout(r, ms)) } // sostituibile nelle prove

// Il contatto VAPID deve essere un indirizzo mailto: o https:. Un'email scritta da sola (causa delle notifiche mai arrivate fino al
// 28/12/2026) si completa; qualunque altra cosa si sostituisce, invece di bloccare tutti gli invii.
export function vapidSubject(v) {
  const s = String(v || '').trim().replace(/^["']|["']$/g, '')
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(s) || /^https:\/\/[^\s]+$/i.test(s)) return s
  return /^[^\s@:]+@[^\s@]+$/.test(s) ? `mailto:${s}` : 'mailto:info@wisiverse.com'
}
const vapid = () => {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim(), privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  return publicKey && privateKey ? { subject: vapidSubject(process.env.VAPID_SUBJECT), publicKey, privateKey } : null
}
const WHY = {
  400: 'richiesta rifiutata dal servizio notifiche', 401: 'chiave non accettata dal servizio notifiche', 403: 'iscrizione creata con una chiave diversa',
  404: 'iscrizione non più valida', 410: 'iscrizione scaduta', 413: 'messaggio troppo lungo', 429: 'troppe notifiche in poco tempo',
}

export async function sendPush(sub, payload, { topic, urgency = 'high' } = {}) {
  const vapidDetails = vapid()
  if (!vapidDetails) return { ok: false, status: 0, why: 'chiavi VAPID mancanti sul server' }
  for (let i = 0; ; i++) {
    try {
      const r = await P.send({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload),
        { vapidDetails, TTL: 3600, urgency, timeout: 10000, ...(topic ? { topic: topic.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) } : {}) })
      return { ok: true, status: r.statusCode }
    } catch (e) {
      const status = e.statusCode || 0
      if (i < 1 && (!status || status === 429 || status >= 500)) { await P.wait(1000); continue } // problema passeggero: un altro tentativo
      const detail = String(e.body || (status ? '' : e.message) || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
      return { ok: false, status, why: [WHY[status] || (status ? `errore ${status}` : 'invio non riuscito'), detail].filter(Boolean).join(': ') }
    }
  }
}

// items: [{ sub, payload, topic }]. Registra ogni esito e toglie le iscrizioni scadute (404/410)
export async function deliver(items) {
  const out = { sent: 0, failed: 0, removed: 0 }, bySub = new Map(), dead = new Set()
  for (let i = 0; i < items.length; i += 20) await Promise.all(items.slice(i, i + 20).map(async it => {
    const rid = crypto.randomBytes(6).toString('hex')
    const r = await sendPush(it.sub, { ...it.payload, ack: `${it.sub.id}.${rid}` }, { topic: it.topic }).catch(e => ({ ok: false, status: 0, why: e.message }))
    if (r.ok) out.sent++; else out.failed++
    if (r.status === 404 || r.status === 410) dead.add(it.sub.id)
    if (!bySub.has(it.sub.id)) bySub.set(it.sub.id, [])
    bySub.get(it.sub.id).push({ rid, at: Date.now(), title: String(it.payload.title || '').slice(0, 80), ...r })
  }))
  for (const [id, rows] of bySub) try { const old = (await getMeta(LOG + id))?.hist || []; await setMeta(LOG + id, { hist: [...rows.reverse(), ...old].slice(0, KEEP) }) } catch (e) { console.error('esito notifica non salvato', e.message) }
  if (dead.size) try { await q(db().from('wt_subs').delete().in('id', [...dead])); out.removed = dead.size } catch { /* si riprova al prossimo invio */ }
  return out
}

// Dispositivi con le notifiche accese. liq:devices = iscritti di prima solo a Liquidità: ora valgono per tutto
async function alertSubs() {
  const [subs, liq] = await Promise.all([q(db().from('wt_subs').select('*')), getMeta('liq:devices')])
  return subs.filter(s => s.trade_alerts || liq?.[s.id])
}
export async function notifyAll(payloads) {
  if (!payloads?.length) return { sent: 0, failed: 0 }
  try {
    const subs = await alertSubs()
    return await deliver(payloads.flatMap(p => subs.map(sub => ({ sub, payload: p, topic: p.tag }))))
  } catch (e) { console.error('notifiche', e.message); return { sent: 0, failed: payloads.length, error: e.message } }
}
export const notifyTrades = notifyAll

// ---------- Iscrizione di un dispositivo ----------
export const subId = endpoint => crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 24)
const byEndpoint = e => (typeof e === 'string' && e ? q(db().from('wt_subs').select('*').eq('endpoint', e).maybeSingle()) : null)
// admin = richiesta con il codice di controllo. Senza codice (rinnovo automatico del browser) vale solo se sostituisce
// un'iscrizione già accesa: l'indirizzo vecchio lo conosce solo quel dispositivo.
export async function subscribe({ subscription: s, old }, admin) {
  const prev = old && old !== s.endpoint ? await byEndpoint(old) : null, cur = await byEndpoint(s.endpoint), now = Date.now()
  const liq = await getMeta('liq:devices'), was = r => !!r && (r.trade_alerts || !!liq?.[r.id])
  const on = admin || was(prev) || was(cur), id = subId(s.endpoint)
  await q(db().from('wt_subs').upsert({ id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, trade_alerts: on, last_seen: now, created_at: cur?.created_at || now }, { onConflict: 'endpoint' }))
  if (prev) await q(db().from('wt_subs').delete().eq('id', prev.id))
  return { ok: true, id, on }
}
export async function pushStatus(endpoint) {
  const sub = await byEndpoint(endpoint)
  if (!sub) return { known: false, renew: true }
  const last = ((await getMeta(LOG + sub.id))?.hist || [])[0] || null
  // rifiutata per colpa dell'iscrizione: l'app la rifà da sola
  const renew = !!last && !last.ok && [400, 401, 403, 404, 410].includes(last.status) && last.at >= sub.created_at
  return { known: true, on: sub.trade_alerts || !!(await getMeta('liq:devices'))?.[sub.id], since: sub.created_at, renew, last: last && { at: last.at, title: last.title, ok: last.ok, status: last.status, why: last.why || null, ack: last.ack || null } }
}
// Prova: stesso percorso degli avvisi veri, solo su questo dispositivo
export async function testPush(endpoint) {
  const sub = await byEndpoint(endpoint)
  if (!sub) return null
  await deliver([{ sub, topic: 'prova', payload: { title: 'Prova notifica', body: 'Le notifiche arrivano. Valgono per le operazioni e per la Liquidità.', url: '/liquidita', tag: 'prova' } }])
  return pushStatus(endpoint)
}
// Il telefono conferma di aver mostrato la notifica
export async function ackPush(code) {
  const m = /^([0-9a-f]{24})\.([0-9a-f]{12})$/.exec(String(code || ''))
  const log = m && await getMeta(LOG + m[1]), row = log?.hist.find(x => x.rid === m[2])
  if (!row || row.ack) return { ok: false }
  row.ack = Date.now()
  await setMeta(LOG + m[1], log)
  return { ok: true }
}
