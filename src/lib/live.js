// Il flusso in tempo reale dell'app (uno solo) e gli agganci per React. Regole in liveFeed.js.
import { useEffect, useRef, useState } from 'react'
import { createFeed } from './liveFeed.js'
import { get } from './api.js'

export const feed = createFeed({ Socket: globalThis.WebSocket, fetchPrice: s => get(`/api/liq/price?symbol=${s}`), doc: document })
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function useLive() {
  const [s, set] = useState(() => feed.snapshot())
  useEffect(() => feed.subscribe(set), [])
  return s
}
// prezzo mostrato: scivola verso l'ultimo ricevuto invece di saltare. symbol = titolo aspettato: con un altro titolo aperto resta null
export function useLivePrice(symbol) {
  const of = s => (s.symbol === symbol ? s.price : null), [p, set] = useState(() => of(feed.snapshot())), cur = useRef(p)
  useEffect(() => {
    let raf = 0
    const put = v => { cur.current = v; set(v) }
    put(of(feed.snapshot()))
    const off = feed.subscribe(s => {
      if (!(of(s) > 0)) return
      cancelAnimationFrame(raf)
      const from = cur.current, to = s.price, t0 = performance.now()
      if (from === to) return
      if (from === null || calm()) return put(to)
      const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / 300)); put(k === 1 ? to : from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1) raf = requestAnimationFrame(step) }
      raf = requestAnimationFrame(step)
    })
    return () => { off(); cancelAnimationFrame(raf) }
  }, [symbol])
  return p
}
