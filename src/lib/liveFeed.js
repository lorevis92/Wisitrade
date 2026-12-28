// Prezzo in tempo reale del titolo aperto nella sezione Liquidità (use() lo cambia): UN WebSocket pubblico di Bitunix (nessuna chiave) con la candela in corso
// da 5 minuti. Serve solo a mostrare: i segnali nascono sul server, da candele chiuse.
//  - se il flusso tace o cade si ricollega da solo (attese crescenti) e intanto il prezzo si legge dal server ogni pochi secondi;
//  - senza dati nuovi, o con il prezzo identico troppo a lungo, `stale` diventa true;
//  - a pagina non visibile, o senza nessuno che guarda, si ferma tutto.
// Prove: node tests/liquidity-live.test.mjs
export const M5 = 300000
export const POLL_MS = 3000, QUIET_MS = 5000, DEAD_MS = 15000, STALE_MS = 20000, FROZEN_MS = 60000
const PING_MS = 15000, URL_WS = 'wss://fapi.bitunix.com/public/', CH = 'market_kline_5min'

// candele del server + candela in corso del flusso. Una candela letta solo dal prezzo (part) non conosce apertura, massimo e minimo veri.
export function mergeBars(bars, live) {
  if (!bars?.length || !live) return bars
  const last = bars[bars.length - 1]
  if (live.t < last.t) return bars
  if (live.t > last.t) return [...bars, bar(live)]
  const x = { t: last.t, o: live.part ? last.o : live.o, h: Math.max(last.h, live.h), l: Math.min(last.l, live.l), c: live.c, v: Math.max(live.v || 0, last.v || 0) }
  return [...bars.slice(0, -1), x]
}
const bar = ({ t, o, h, l, c, v }) => ({ t, o, h, l, c, v: v || 0 })
// tempo alla chiusura della candela, m:ss
export function countdown(now, ms = M5) {
  const s = Math.ceil((ms - (now % ms)) / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function createFeed({ Socket, fetchPrice, doc = null, symbol: first = 'BTCUSDT' }) {
  const subs = new Set()
  let symbol = first
  let ws = null, timer = 0, retryAt = 0, retry = 0, wsAt = 0, openedAt = 0, pingAt = 0, pollAt = 0, polling = false, gen = 0, offs = []
  let snap = null, gotAt = 0, movedAt = 0, startedAt = 0, flag = ''
  const now = () => Date.now()
  const stale = () => { const t = now(), from = Math.max(gotAt, startedAt); return t - from > STALE_MS || (!!snap && t - Math.max(movedAt, startedAt) > FROZEN_MS) }
  const live = () => !!wsAt && now() - wsAt <= QUIET_MS
  const down = () => !live() && now() - startedAt > 8000 // flusso caduto (non: appena aperto)
  const state = () => `${stale()}|${down()}`
  const emit = () => { flag = state(); const s = api.snapshot(); subs.forEach(f => f(s)) }
  const got = (price, bar) => { const t = now(); gotAt = t; if (price !== snap?.price) movedAt = t; snap = { price, bar }; emit() }

  function onMessage(ev) {
    let m
    try { m = JSON.parse(ev.data) } catch { return }
    if (m?.ch !== CH || m.symbol !== symbol || !m.data) return
    const d = m.data, ts = Number(m.ts), o = +d.o, c = +d.c
    if (!(o > 0) || !(c > 0) || !(ts > 0)) return
    wsAt = now(); retry = 0
    offs = [...offs, ts - wsAt].slice(-20) // la differenza più alta è quella con meno ritardo di rete
    const h = Math.max(+d.h, o, c), l = Math.min(+d.l, o, c), p = snap?.bar
    let t = Math.floor(ts / M5) * M5
    if (p && !p.part && p.t < t && p.o === o && p.h === h && p.l === l) t = p.t // ultimo messaggio della candela appena chiusa
    if (p && t < p.t) return
    got(c, { t, o, h, l, c, v: +d.b || 0 })
  }
  function drop() { const s = ws; ws = null; if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close() } catch { /* già chiuso */ } } }
  function again() { drop(); retryAt = now() + Math.min(30000, 1000 * 2 ** retry++) }
  function connect() {
    let s
    try { s = new Socket(URL_WS) } catch { again(); return }
    ws = s; openedAt = pingAt = now()
    s.onopen = () => s.send(JSON.stringify({ op: 'subscribe', args: [{ symbol, ch: CH }] }))
    s.onmessage = onMessage
    s.onclose = s.onerror = () => { if (ws === s) again() }
  }
  async function poll() {
    if (polling) return
    polling = true; pollAt = now()
    const g = gen
    try {
      const x = await fetchPrice(symbol)
      if (g !== gen || live() || !(x?.price > 0)) return
      if (!offs.length && x.at > 0) offs = [x.at - now()]
      const t = Math.floor(api.time() / M5) * M5, p = snap?.bar, c = x.price
      got(c, p?.t === t ? { ...p, h: Math.max(p.h, c), l: Math.min(p.l, c), c } : { t, o: c, h: c, l: c, c, v: 0, part: true })
    } catch { /* si riprova al giro dopo; se dura, stale */ } finally { polling = false }
  }
  function tick() {
    const t = now()
    if (ws && t - Math.max(wsAt, openedAt) > DEAD_MS) again()
    if (!ws && t >= retryAt) connect()
    if (ws?.readyState === 1 && t - pingAt >= PING_MS) { pingAt = t; try { ws.send(JSON.stringify({ op: 'ping', ping: Math.floor(t / 1000) })) } catch { /* si ricollega */ } }
    if (t - Math.max(wsAt, startedAt) > QUIET_MS - 1000 && t - pollAt >= POLL_MS) poll()
    if (stale() || flag !== state()) emit()
  }
  function start() {
    if (timer || !subs.size || doc?.hidden) return
    startedAt = now(); retry = 0; retryAt = 0; wsAt = 0; pollAt = 0
    timer = setInterval(tick, 1000)
    connect()
  }
  function stop() { gen++; clearInterval(timer); timer = 0; drop(); wsAt = 0 }
  doc?.addEventListener('visibilitychange', () => (doc.hidden ? stop() : start()))
  const api = {
    // price e bar sono null finché non arriva niente; age = da quanto il prezzo è fermo
    snapshot: () => ({ symbol, price: null, bar: null, ...snap, stale: stale(), down: down(), age: now() - Math.max(now() - gotAt > STALE_MS ? gotAt : movedAt, startedAt) }),
    time: () => now() + (offs.length ? Math.max(...offs) : 0), // ora dell'exchange
    timed: () => offs.length > 0,
    running: () => !!timer,
    symbol: () => symbol,
    // altro titolo: si riparte da zero, nessun prezzo di quello prima. Chi ascolta lo sa subito dopo (si può chiamare mentre React disegna)
    use(s) { if (s === symbol) return; const on = !!timer; stop(); symbol = s; snap = null; gotAt = movedAt = 0; startedAt = now(); if (on) start(); Promise.resolve().then(emit) },
    subscribe(f) { subs.add(f); start(); return () => { subs.delete(f); if (!subs.size) stop() } },
  }
  return api
}
