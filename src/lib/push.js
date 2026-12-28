// Notifiche push: un solo interruttore per operazioni e Liquidità. L'iscrizione si controlla a ogni apertura dell'app e si rifà da
// sola se è scaduta, sparita, rifiutata o creata con una chiave diversa da quella del server.
import { get, post } from './api.js'
import { load, save } from './store.js'

const b64ToBytes = s => {
  const raw = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}
const sameKey = (sub, key) => {
  const a = sub.options?.applicationServerKey
  if (!a) return true // il browser non lo dice: decide l'esito degli invii
  const x = new Uint8Array(a), y = b64ToBytes(key)
  return x.length === y.length && x.every((v, i) => v === y[i])
}

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

export async function registerSW() {
  if (!('serviceWorker' in navigator)) return null
  try { return await navigator.serviceWorker.register('/sw.js') } catch { return null }
}
export async function currentSubscription() {
  if (!pushSupported()) return null
  return (await navigator.serviceWorker.ready).pushManager.getSubscription()
}

async function connect() {
  const { key } = await get('/api/push/key')
  if (!key) throw new Error('Chiave delle notifiche non configurata sul server')
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription(), old = load('pushEndpoint', null)
  if (sub) {
    old = sub.endpoint
    const bad = !sameKey(sub, key) || (load('push', null) !== null && (await post('/api/push/status', { endpoint: sub.endpoint })).renew)
    if (bad) { await sub.unsubscribe().catch(() => {}); sub = null }
  }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) })
  const r = await post('/api/push/subscribe', { subscription: sub.toJSON(), old })
  if (!r.on) throw new Error('Serve il codice di controllo: inseriscilo in Strategia o in Liquidità')
  save('pushEndpoint', sub.endpoint); save('push', true)
  return sub
}
let job = null // una alla volta: due controlli insieme rifarebbero l'iscrizione due volte
const once = () => (job ||= connect().finally(() => { job = null }))

export async function enablePush() {
  if (!pushSupported()) throw new Error('Questo browser non supporta le notifiche push')
  if (!load('adminCode', '')) throw new Error('Serve il codice di controllo: inseriscilo in Strategia o in Liquidità')
  if (await Notification.requestPermission() !== 'granted') throw new Error('Permesso notifiche negato: consentilo nelle impostazioni del telefono, alla voce notifiche dell\'app')
  return once()
}
// All'apertura dell'app: true se le notifiche sono attive. liqDevice e tradeAlerts = interruttori di prima
export async function ensurePush() {
  if (!pushSupported() || Notification.permission !== 'granted' || !load('adminCode', '')) return false
  const want = load('push', null) ?? (load('liqDevice', false) || load('tradeAlerts', false) || !!(await currentSubscription()))
  if (!want) return false
  await once()
  return true
}
export async function disablePush() {
  save('push', false); save('liqDevice', false); save('tradeAlerts', false)
  const sub = await currentSubscription()
  if (!sub) return
  await post('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {})
  await sub.unsubscribe()
}
export async function pushState() {
  const sub = await currentSubscription()
  return sub ? post('/api/push/status', { endpoint: sub.endpoint }) : { known: false }
}
export async function testPush() {
  const sub = await currentSubscription()
  if (!sub) throw new Error('Notifiche non attive su questo dispositivo')
  return post('/api/push/test', { endpoint: sub.endpoint })
}
