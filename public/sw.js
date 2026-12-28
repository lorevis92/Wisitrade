// Service worker Wisi Trade: mostra le notifiche (operazioni e Liquidità), conferma al server di averle mostrate e al tocco apre
// la pagina indicata.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

self.addEventListener('push', event => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { title: 'Wisi Trade', body: event.data?.text() } }
  event.waitUntil(
    // la conferma arriva solo se la notifica è comparsa davvero; se la rete manca non cambia niente
    self.registration.showNotification(data.title || 'Wisi Trade', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: data.tag,
      renotify: !!data.tag,
      ...(Array.isArray(data.actions) ? { actions: data.actions } : {}),
      data: { url: data.url || '/', guide: data.guide || null },
    }).then(() => data.ack && fetch('/api/push/ack', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ack: data.ack }) }).catch(() => {}))
  )
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const d = event.notification.data || {}
  const url = (event.action === 'guide' && d.guide) || d.url || '/' // «Cos'è?» apre la scheda della Guida
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of all) {
      if ('focus' in c) { await c.focus(); if ('navigate' in c) return c.navigate(url) }
    }
    return self.clients.openWindow(url)
  })())
})

// Il browser ha cambiato l'iscrizione: si rifà e si sostituisce la vecchia sul server, anche ad app chiusa
self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => {
    const { key } = await fetch('/api/push/key').then(r => r.json())
    const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (key.length % 4)) % 4)), c => c.charCodeAt(0))
    const sub = event.newSubscription || await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
    await fetch('/api/push/subscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON(), old: event.oldSubscription?.endpoint || null }) })
  })().catch(() => {}))
})
