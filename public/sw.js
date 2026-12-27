// Service worker Wisi Trade: riceve le notifiche delle operazioni della strategia e al tocco apre la pagina indicata.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

self.addEventListener('push', event => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { title: 'Wisi Trade', body: event.data?.text() } }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Wisi Trade', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: data.tag,
      renotify: !!data.tag,
      ...(Array.isArray(data.actions) ? { actions: data.actions } : {}),
      data: { url: data.url || '/', guide: data.guide || null },
    })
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
