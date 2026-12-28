// Flusso in tempo reale di Bitunix per il controllo delle posizioni di Liquidità (Prova e Reale): WebSocket pubblico, nessuna chiave, nessun ordine.
// Canali: ogni scambio (`trade`), ultimo prezzo (`ticker`) e candela da 1 minuto in corso, per i massimi e minimi che gli scambi non riportano.
// Tra un giro e l'altro del controllo i prezzi si accumulano qui, in ordine: un tocco di un attimo non sfugge.
// Se tace o cade, alive() diventa falso (chi lo usa passa alle richieste) e poll(), chiamata a ogni giro, lo ricollega da sola.
export const QUIET_MS = 4000, DEAD_MS = 8000
const PING_MS = 15000, URL_WS = 'wss://fapi.bitunix.com/public/', CHANNELS = ['trade', 'ticker', 'market_kline_1min'], M1 = 60000

export function createStream({ Socket = globalThis.WebSocket, symbols, now = () => Date.now() }) {
  if (!Socket) return null // senza WebSocket restano le richieste
  const S = new Map()
  let ws = null, retryAt = 0, retry = 0, since = 0, pingAt = 0, waiting = null
  const of = s => { if (!S.has(s)) S.set(s, { buf: [], last: null, at: 0, odd: null, k: null }); return S.get(s) }
  symbols.forEach(of)
  function tick(sym, p, ts) {
    const x = S.get(sym), r = now()
    if (!(p > 0)) return
    // un prezzo isolato lontano più del 3% è un errore di dati: vale solo se il successivo lo conferma
    if (x.last && Math.abs(p / x.last - 1) > 0.03 && !(x.odd && Math.abs(p / x.odd - 1) < 0.01)) { x.odd = p; return }
    x.odd = null; x.last = p; x.buf.push({ p, t: ts > 0 ? Math.min(ts, r) : r, r, x: true })
    if (x.buf.length > 4000) { const by = [...x.buf].sort((a, b) => a.p - b.p); x.buf = [by[0], by.at(-1), x.buf.at(-1)].sort((a, b) => a.r - b.r) }
    if (waiting?.test(sym, p)) { const w = waiting; waiting = null; w.ok() }
  }
  function onMessage(ev) {
    let m
    try { m = JSON.parse(ev.data) } catch { return }
    const x = S.get(m?.symbol), ts = Number(m?.ts), d = m?.data
    if (!x || !d) return
    x.at = now(); retry = 0
    if (m.ch === 'trade' && Array.isArray(d)) for (const y of [...d].reverse()) tick(m.symbol, +y.p, ts)
    else if (m.ch === 'ticker') tick(m.symbol, +d.la, ts)
    else if (m.ch === 'market_kline_1min') {
      const k = { m: Math.floor(ts / M1), o: +d.o, h: +d.h, l: +d.l }, was = x.k
      // massimo o minimo nuovo della stessa candela: è successo dopo il messaggio di prima
      if (was?.m === k.m && was.o === k.o) { if (k.h > was.h) tick(m.symbol, k.h, ts); if (k.l < was.l) tick(m.symbol, k.l, ts) }
      x.k = k; tick(m.symbol, +d.c, ts)
    }
  }
  function drop() { const s = ws; ws = null; if (s) { s.onopen = s.onmessage = s.onclose = null; s.onerror = () => {}; try { s.close() } catch { /* già chiuso */ } } }
  function again() { drop(); retryAt = now() + Math.min(10000, 500 * 2 ** retry++) }
  function connect() {
    let s
    try { s = new Socket(URL_WS) } catch { again(); return }
    ws = s; since = pingAt = now()
    s.onopen = () => s.send(JSON.stringify({ op: 'subscribe', args: [...S.keys()].flatMap(symbol => CHANNELS.map(ch => ({ symbol, ch }))) }))
    s.onmessage = onMessage
    s.onclose = s.onerror = () => { if (ws === s) again() }
  }
  const api = {
    poll() {
      const t = now()
      if (ws && [...S.values()].some(x => t - Math.max(x.at, since) > DEAD_MS)) again()
      if (!ws && t >= retryAt) connect()
      if (ws?.readyState === 1 && t - pingAt >= PING_MS) { pingAt = t; try { ws.send(JSON.stringify({ op: 'ping', ping: Math.floor(t / 1000) })) } catch { /* si ricollega */ } }
    },
    want(list) { if (list.some(s => !S.has(s))) { list.forEach(of); drop(); retryAt = 0 } },
    alive: s => !!ws && S.get(s)?.at >= since && now() - S.get(s).at <= QUIET_MS,
    last: s => S.get(s)?.last ?? null,
    take(s) { const x = S.get(s), b = x?.buf || []; if (x) x.buf = []; return b },
    // si risveglia al primo prezzo che interessa, senza aspettare il giro dopo
    until: test => new Promise(ok => { waiting = { test, ok } }),
    close() { waiting = null; drop() },
  }
  api.poll()
  return api
}
