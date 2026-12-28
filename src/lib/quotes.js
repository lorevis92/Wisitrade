// Prezzi in tempo reale dei titoli con una posizione aperta (e di quello che si sta per aprire): un solo WebSocket pubblico di Bitunix per tutti,
// con il book, così il guadagno è quello che si avrebbe chiudendo adesso. Solo da mostrare: stop e chiusure li decide il server.
// Parte quando qualcuno guarda, si ferma a pagina nascosta. Regole di ricollegamento in shared/stream.js.
import { useEffect, useRef, useState } from 'react'
import { createStream } from '@shared/stream.js'

const users = new Map() // chi guarda → titoli
const ticks = new Set() // funzioni (titolo, prezzo) chiamate a ogni prezzo
let feed = null, timer = 0
const wanted = () => [...new Set([...users.values()].flat())]
function sync() {
  const list = wanted()
  if (!list.length || document.hidden) { feed?.close(); feed = null; clearInterval(timer); timer = 0; return }
  if (!feed) { feed = createStream({ symbols: list, book: true, keep: false, onTick: (s, p) => ticks.forEach(f => f(s, p)) }); timer = setInterval(() => feed?.poll(), 1000) } else feed.want(list)
}
document.addEventListener('visibilitychange', sync)

// { TITOLO: { p, a, b } } di adesso: a = miglior vendita, b = miglior acquisto. Manca chi non ha dati freschi
export function quote(s) {
  if (!feed?.alive(s)) return null
  const k = feed.book(s), p = feed.last(s) ?? k?.p
  return p > 0 ? { p, ...(k ? { a: k.a[0][0], b: k.b[0][0], book: k } : {}) } : null
}
function useWatching(key) {
  const me = useRef({})
  useEffect(() => { const list = key ? key.split(',') : []; if (list.length) users.set(me.current, list); else users.delete(me.current); sync(); return () => { users.delete(me.current); sync() } }, [key])
}
export function useQuotes(perps, ms = 300) {
  const key = [...new Set(perps)].sort().join(','), [q, set] = useState({})
  useWatching(key)
  useEffect(() => {
    if (!key) return
    const go = () => { if (!document.hidden) set(Object.fromEntries(key.split(',').map(s => [s, quote(s)]).filter(x => x[1]))) }
    go(); const id = setInterval(go, ms)
    return () => clearInterval(id)
  }, [key, ms])
  return q
}
// ogni prezzo appena arriva, per accorgersi subito di uno stop toccato
export function useTicks(perps, fn) {
  const key = [...new Set(perps)].sort().join(','), cur = useRef(fn)
  cur.current = fn
  useWatching(key)
  useEffect(() => { if (!key) return; const f = (s, p) => cur.current(s, p); ticks.add(f); return () => ticks.delete(f) }, [key])
}
// true per un po' quando un prezzo ha superato il punto in cui lo stop si muove: la pagina rilegge subito le posizioni. list = [{ perp, side, rise }]
export function useStopDue(list) {
  const on = list.filter(x => x.rise > 0), key = JSON.stringify(on.map(x => [x.perp, x.side, x.rise])), [due, set] = useState(false), id = useRef(0)
  useEffect(() => { set(false); clearTimeout(id.current); id.current = 0; return () => clearTimeout(id.current) }, [key])
  useTicks(on.map(x => x.perp), (s, p) => { if (!id.current && on.some(x => x.perp === s && x.side * (p - x.rise) >= 0)) { set(true); id.current = setTimeout(() => { id.current = 0; set(false) }, 20000) } })
  return due
}
