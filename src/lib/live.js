// Il flusso in tempo reale dell'app (uno solo) e gli agganci per React. Regole in liveFeed.js.
import { useEffect, useRef, useState } from 'react'
import { createFeed } from './liveFeed.js'
import { get } from './api.js'

export const feed = createFeed({ Socket: globalThis.WebSocket, fetchPrice: () => get('/api/liq/price'), doc: document })
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function useLive() {
  const [s, set] = useState(() => feed.snapshot())
  useEffect(() => feed.subscribe(set), [])
  return s
}
// prezzo mostrato: scivola verso l'ultimo ricevuto invece di saltare
export function useLivePrice(on = true) {
  const [p, set] = useState(() => (on ? feed.snapshot().price : null)), cur = useRef(p)
  useEffect(() => {
    if (!on) return
    let raf = 0
    const put = v => { cur.current = v; set(v) }
    const off = feed.subscribe(s => {
      if (!(s.price > 0)) return
      cancelAnimationFrame(raf)
      const from = cur.current, to = s.price, t0 = performance.now()
      if (from === to) return
      if (from === null || calm()) return put(to)
      const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / 300)); put(k === 1 ? to : from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1) raf = requestAnimationFrame(step) }
      raf = requestAnimationFrame(step)
    })
    return () => { off(); cancelAnimationFrame(raf) }
  }, [on])
  return p
}
// true per un po' quando il prezzo ha superato il punto in cui lo stop si muove: la pagina rilegge subito la posizione. list = [{ side, rise }]
export function useStopDue(list) {
  const key = JSON.stringify(list.filter(x => x.rise > 0).map(x => [x.side, x.rise])), [due, set] = useState(false)
  useEffect(() => {
    set(false)
    const l = JSON.parse(key)
    if (!l.length) return
    let id = 0
    const off = feed.subscribe(s => { if (!id && s.price > 0 && l.some(([side, p]) => side * (s.price - p) >= 0)) { set(true); id = setTimeout(() => set(false), 20000) } })
    return () => { off(); clearTimeout(id) }
  }, [key])
  return due
}
