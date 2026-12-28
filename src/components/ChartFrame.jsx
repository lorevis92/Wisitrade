// Base di tutti i grafici dell'app, con gli stessi gesti di RSI Algo System. Il grafico si crea UNA volta sola: candele, zone,
// segnali e linee si aggiornano dentro lo stesso grafico, senza muovere la vista né lo zoom.
// Gesti: si trascina in ogni direzione, pizzico o rotella per lo zoom, l'asse dei prezzi e quello del tempo si allargano o si
// stringono; doppio tocco su un asse lo riporta alla scala automatica; "Auto" riporta alla vista normale.
// Sul telefono, dentro la pagina, il primo tocco attiva il grafico: prima il dito scorre la pagina. A tutto schermo è sempre attivo.
//
//  bars    candele { t, o, h, l, c, v }          dec    decimali del prezzo
//  layer   { boxes, segs, paths, dots }, tempi in ms (b: null = fino al bordo destro); non cambia mai la scala
//  lines   [{ id, price, color, dash, width }]   linee di prezzo con il valore sull'asse; fuori scala resta una freccia sul bordo
//  view    { from, to } in ms o null = ultime candele; viewKey diverso = vista nuova
//  reveal  istante da tenere in vista (cambia solo se non si vede già)
//  now     linea del prezzo attuale (false per le giornate finite)
//  feed    flusso in tempo reale (lib/liveFeed.js), solo Liquidità: muove candela in corso e linea del prezzo dentro lo stesso grafico,
//          senza passare da React, e scrive sotto il prezzo quanto manca alla prossima candela. Senza feed non cambia niente.
//  onDot(dot) segnale toccato · onPick(prezzo) con picking attivo
import { useCallback, useEffect, useRef, useState } from 'react'
import { createChart, CandlestickSeries, HistogramSeries, LineStyle, CrosshairMode } from 'lightweight-charts'
import Icon from './Icon.jsx'
import { attachTip } from './chartTip.js'
import { useBackClose } from '../lib/backClose.js'
import { C, FONT, rgba } from '../lib/theme.js'
import { mergeBars, countdown } from '../lib/liveFeed.js'

const tz = t => Math.floor(t / 1000) - new Date(t).getTimezoneOffset() * 60
const VISIBLE = 90, DOUBLE_TAP = 320, TOUCH_R = 26, MOUSE_R = 14
const gestures = on => ({
  handleScroll: { mouseWheel: on, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
  handleScale: { mouseWheel: on, pinch: on, axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: { time: false, price: true } },
})
const fine = () => matchMedia('(hover: hover) and (pointer: fine)').matches
const same = (x, y) => x && y && x.t === y.t && x.o === y.o && x.h === y.h && x.l === y.l && x.c === y.c
// posizione di un istante tra le candele (anche dopo l'ultima)
function indexOf(bars, t) {
  let lo = 0, hi = bars.length - 1
  if (t > bars[hi].t) return hi
  while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].t < t) lo = m + 1; else hi = m }
  return lo
}

// Zone, linee e pallini disegnati insieme alle candele: seguono vista e zoom e non toccano la scala
function layerPrimitive(a) {
  let request = null
  const at = (chart, t) => chart.timeScale().logicalToCoordinate(indexOf(a.bars, t))
  const draw = part => ({
    draw(target) {
      const { chart, candles, bars, layer } = a
      if (!layer || !bars?.length) return
      target.useMediaCoordinateSpace(({ context: ctx, mediaSize: { width: W } }) => {
        const y = p => candles.priceToCoordinate(p)
        if (part === 'back') {
          for (const b of layer.boxes || []) {
            const x1 = at(chart, b.a), x2 = b.b ? at(chart, b.b) : W, y1 = y(b.hi), y2 = y(b.lo)
            if (x1 == null || x2 == null || y1 == null || y2 == null || x2 <= x1) continue
            ctx.fillStyle = b.fill; ctx.fillRect(x1, y1, x2 - x1, Math.max(1, y2 - y1))
          }
          for (const s of layer.segs || []) {
            const x1 = at(chart, s.a), x2 = s.b ? at(chart, s.b) : W, yy = y(s.p)
            if (x1 == null || yy == null) continue
            ctx.strokeStyle = s.color; ctx.lineWidth = s.w || 1; ctx.setLineDash(s.dash ? [5, 4] : [])
            ctx.beginPath(); ctx.moveTo(x1, yy); ctx.lineTo(x2, yy); ctx.stroke()
          }
          ctx.setLineDash([])
        } else {
          for (const p of layer.paths || []) {
            ctx.strokeStyle = p.color; ctx.lineWidth = 1.5; ctx.beginPath()
            p.pts.forEach((q, i) => { const x = at(chart, q.t), yy = y(q.v); if (x == null || yy == null) return; i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy) })
            ctx.stroke()
          }
          a.hits = []
          const used = new Map()
          for (const d of layer.dots || []) {
            const i = indexOf(bars, d.t), x = chart.timeScale().logicalToCoordinate(i), key = `${i}|${d.up}`, n = used.get(key) || 0
            const edge = y(d.p ?? (d.up ? bars[i].h : bars[i].l))
            used.set(key, n + 1)
            if (x == null || edge == null) continue
            const r = d.on ? 6.5 : d.dim ? 3.5 : 5, yy = d.p ? edge : edge + (d.up ? -1 : 1) * (12 + n * 15)
            if (d.on) { ctx.beginPath(); ctx.arc(x, yy, 12, 0, 7); ctx.fillStyle = rgba(d.color, 0.22); ctx.fill() }
            ctx.beginPath(); ctx.arc(x, yy, r, 0, 7)
            if (d.hollow) { ctx.lineWidth = 2; ctx.strokeStyle = d.color; ctx.stroke() } else {
              ctx.fillStyle = d.dim ? rgba(d.color, d.on ? 0.9 : 0.55) : d.color; ctx.fill()
              ctx.lineWidth = 2; ctx.strokeStyle = C.ink; ctx.stroke()
              if (d.on) { ctx.beginPath(); ctx.arc(x, yy, r + 1.5, 0, 7); ctx.lineWidth = 1.5; ctx.strokeStyle = C.ivory; ctx.stroke() }
            }
            if (d.id !== undefined) a.hits.push({ x, y: yy, d })
          }
        }
      })
    },
  })
  const back = { zOrder: () => 'bottom', renderer: () => draw('back') }, front = { zOrder: () => 'top', renderer: () => draw('front') }
  // prezzo in tempo reale e, sotto, il tempo alla prossima candela: posizione fissa, così le altre etichette si spostano e non li separano
  const nowY = () => (a.shown > 0 ? a.candles.priceToCoordinate(a.shown) : null)
  const seen = () => { const y = nowY(); return y !== null && y > 0 && y < (a.chart?.panes()[0]?.getHeight() || 0) }
  const label = (dy, text) => { const y = () => (nowY() ?? -1000) + dy; return { coordinate: y, fixedCoordinate: y, text, textColor: () => C.ink, backColor: () => C.gold, visible: () => seen() && !!text(), tickVisible: () => false } }
  const none = [], live = [label(0, () => (a.shown > 0 ? a.shown.toFixed(a.dec) : '')), label(16, () => a.clock || '')]
  return { priceAxisViews: () => (a.feed ? live : none), attached(p) { request = p.requestUpdate }, detached() { request = null }, updateAllViews() {}, paneViews: () => [back, front], redraw: () => request?.() }
}

export default function ChartFrame({ bars, dec = 2, volume = false, layer = null, lines = null, view = null, viewKey = '', reveal = null, onDot = null, onPick = null, picking = false, tip = false, now = true, tools = null, feed = null, lifted = false, label = 'Grafico', empty = null }) {
  const box = useRef(null), host = useRef(null), edges = useRef(null), api = useRef({})
  const [touched, setTouched] = useState(false), [full, setFull] = useState(false), [custom, setCustom] = useState(false)
  const active = touched || full || picking
  const has = !!bars?.length
  Object.assign(api.current, { feed, onDot, onPick, picking, active, view, tipOn: tip })
  useBackClose(full, () => setFull(false))

  // ---------- creazione: una volta sola ----------
  useEffect(() => {
    const el = host.current, a = api.current
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: C.axis, fontFamily: FONT, fontSize: 11, attributionLogo: false, panes: { separatorColor: 'rgba(200,169,106,0.10)', enableResize: false } },
      localization: { locale: 'it-CH' },
      grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(200,169,106,0.06)' } },
      rightPriceScale: { borderVisible: false, minimumWidth: 58, scaleMargins: { top: 0.12, bottom: 0.1 } },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: 4 },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: 'rgba(200,169,106,0.35)', labelBackgroundColor: '#2A2418' }, horzLine: { color: 'rgba(200,169,106,0.35)', labelBackgroundColor: '#2A2418' } },
      ...gestures(false),
    })
    const candles = chart.addSeries(CandlestickSeries, { upColor: C.long, downColor: C.short, borderVisible: false, wickUpColor: rgba(C.long, 0.75), wickDownColor: rgba(C.short, 0.75), priceLineVisible: false, lastValueVisible: false }, 0)
    const vol = volume ? chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceLineVisible: false, lastValueVisible: false }, 1) : null
    if (vol) { chart.panes()[0].setStretchFactor(5); chart.panes()[1].setStretchFactor(1) }
    const prim = layerPrimitive(a)
    candles.attachPrimitive(prim)
    Object.assign(a, { chart, candles, vol, prim, priceLines: new Map(), hits: [], bars: null, fitted: null, userAt: 0 })
    document.fonts?.load(`11px ${FONT}`).then(() => a.chart?.applyOptions({ layout: { fontFamily: FONT } })).catch(() => {})

    a.fit = () => {
      if (!a.bars?.length) return
      const last = a.bars.length - 1, v = a.view
      const r = v ? { from: indexOf(a.bars, v.from), to: v.to >= a.bars[last].t ? last + 4 : indexOf(a.bars, v.to) } : { from: Math.max(-2, last - VISIBLE), to: last + 4 }
      chart.timeScale().setVisibleLogicalRange(r)
    }
    a.auto = () => { for (const p of chart.panes()) p.priceScale('right').applyOptions({ autoScale: true }); a.time = false; a.fit(); setCustom(false); a.place() }
    const priceMoved = () => !chart.priceScale('right', 0).options().autoScale
    const check = () => setCustom(!!(a.time || priceMoved()))

    // valore delle linee fuori scala: freccia sul bordo dell'asse, impilate
    let raf = 0
    a.place = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const box = edges.current, h = chart.panes()[0]?.getHeight() || 0
        if (!box || !h || !a.bars?.length) return
        const top = candles.coordinateToPrice(0), low = candles.coordinateToPrice(h), out = (a.lines || []).filter(l => l.price > top || l.price < low)
        box.style.width = `${chart.priceScale('right', 0).width()}px`
        box.style.height = `${h}px`
        box.innerHTML = ''
        for (const up of [true, false]) {
          const col = document.createElement('div')
          col.className = up ? 'top' : 'low'
          for (const l of out.filter(l => (l.price > top) === up).sort((p, q) => q.price - p.price)) {
            const s = document.createElement('span')
            s.textContent = `${up ? '▲' : '▼'} ${l.price.toFixed(a.dec)}`; s.style.background = l.color
            col.append(s)
          }
          box.append(col)
        }
      })
    }
    const onRange = () => { a.place(); if (Date.now() - a.userAt < 350) { a.time = true; check() } }
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange)

    // il dito sugli assi muove la scala, non la pagina
    const axes = () => {
      const rows = [...(chart.chartElement().querySelector('table')?.rows || [])]
      rows.forEach((tr, i) => { const last = i === rows.length - 1; [...tr.cells].forEach((td, j) => { if (last) td.style.touchAction = 'pan-y'; else if (j === tr.cells.length - 1 && tr.cells.length > 1) td.style.touchAction = 'none' }) })
    }
    axes()
    const ro = new ResizeObserver(() => { axes(); a.place() })
    ro.observe(el)

    const hit = (x, y, r) => (a.hits || []).map(h => [h.d, Math.hypot(h.x - x, h.y - y)]).filter(h => h[1] <= r).sort((p, q) => p[1] - q[1])[0]?.[0]
    a.tapAt = (cx, cy) => { const r = el.getBoundingClientRect(), d = hit(cx - r.left, cy - r.top, TOUCH_R); if (d) a.onDot?.(d); return !!d }
    let moved = false, lastTouch = 0
    chart.subscribeClick(p => {
      if (!p.point || moved || (p.paneIndex || 0) > 0) return
      if (a.picking) { const v = candles.coordinateToPrice(p.point.y); if (v > 0) a.onPick?.(Number(v.toFixed(a.dec))); return }
      const d = hit(p.point.x, p.point.y, Date.now() - lastTouch < 800 ? TOUCH_R : MOUSE_R)
      if (d) a.onDot?.(d)
    })

    // trascinamento in ogni direzione: la libreria sposta il prezzo solo a scala manuale, quindi al primo movimento verticale
    // netto la scala diventa manuale e il prezzo segue il dito
    const fingers = new Set()
    let d = null
    const onDown = e => {
      a.userAt = Date.now(); moved = false
      if (e.pointerType === 'touch') { lastTouch = Date.now(); fingers.add(e.pointerId) }
      if (fingers.size > 1) { d = null; return }
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, h = chart.panes()[0]?.getHeight() || 0
      d = { x: e.clientX, y: e.clientY, h, pane: y < h && x < r.width - chart.priceScale('right', 0).width(), auto: !priceMoved(), from: null, press: true }
    }
    const onMove = e => {
      if (!d) { if (a.active && e.pointerType === 'mouse') el.style.cursor = a.picking ? 'crosshair' : ''; return }
      a.userAt = Date.now()
      const dx = e.clientX - d.x, dy = e.clientY - d.y
      if (Math.hypot(dx, dy) > 6) moved = true
      if (!d.pane || !d.auto) { if (moved) a.place(); return }
      const ps = chart.priceScale('right', 0)
      if (!d.from) {
        if (Math.abs(dy) < 14 || Math.abs(dy) < Math.abs(dx) * 0.6) return
        const r = ps.getVisibleRange()
        if (!r) return
        d.from = r; d.y0 = e.clientY
        ps.setAutoScale(false)
      }
      const k = (e.clientY - d.y0) / d.h * (d.from.to - d.from.from)
      ps.setVisibleRange({ from: d.from.from + k, to: d.from.to + k })
      a.place()
    }
    const onUp = e => { fingers.delete(e.pointerId); if (d) { d = null; a.userAt = Date.now(); setTimeout(check, 0); a.place() } }
    const onAxisReset = y => { if (y > el.getBoundingClientRect().bottom - chart.timeScale().height()) { const f = () => { a.time = false; a.fit(); check() }; setTimeout(f, 40); setTimeout(f, 220) } setTimeout(() => { check(); a.place() }, 60) }
    const onDbl = e => onAxisReset(e.clientY)
    let tapAt = 0
    const onTouchEnd = e => { const q = e.changedTouches[0]; if (q && !moved && Date.now() - tapAt < DOUBLE_TAP) onAxisReset(q.clientY); tapAt = Date.now() }
    const onWheel = () => { if (a.active) { a.userAt = Date.now(); a.place() } }
    el.addEventListener('pointerdown', onDown, true); window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true); window.addEventListener('pointercancel', onUp, true)
    el.addEventListener('dblclick', onDbl, true); el.addEventListener('touchend', onTouchEnd, true); el.addEventListener('wheel', onWheel, { capture: true, passive: true })
    const offTip = attachTip(chart, el, a)
    return () => {
      offTip(); ro.disconnect(); cancelAnimationFrame(raf); chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange)
      el.removeEventListener('pointerdown', onDown, true); window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', onUp, true); window.removeEventListener('pointercancel', onUp, true)
      el.removeEventListener('dblclick', onDbl, true); el.removeEventListener('touchend', onTouchEnd, true); el.removeEventListener('wheel', onWheel, { capture: true })
      chart.remove()
      a.chart = null; a.bars = null
    }
  }, [])

  // ---------- candele: solo la coda se è cambiata solo quella; altrimenti si riscrivono tenendo la vista ferma ----------
  useEffect(() => {
    const a = api.current
    if (!a.chart || !has) return
    const old = a.bars, n = old?.length || 0, src = feed ? mergeBars(bars, feed.snapshot().bar) : bars
    const bar = b => ({ time: tz(b.t), open: b.o, high: b.h, low: b.l, close: b.c }), vb = b => ({ time: tz(b.t), value: b.v || 0, color: rgba(b.c >= b.o ? C.long : C.short, 0.28) })
    let tail = n && src[0].t === old[0].t && src.length >= n && src.length <= n + 3 && src[n - 1].t === old[n - 1].t
    for (let i = Math.max(0, n - 6); tail && i < n - 1; i++) if (!same(old[i], src[i])) tail = false
    a.dec = dec
    if (a.decSet !== dec) { a.candles.applyOptions({ priceFormat: { type: 'price', precision: dec, minMove: Number((10 ** -dec).toFixed(dec)) } }); a.decSet = dec }
    a.bars = src
    if (feed) a.shown = src.at(-1).c
    if (tail) for (let i = n - 1; i < src.length; i++) { a.candles.update(bar(src[i])); a.vol?.update(vb(src[i])) }
    else {
      const r = n && a.fitted === viewKey ? a.chart.timeScale().getVisibleLogicalRange() : null
      // finestra di candele scorsa in avanti: a vista spostata dall'utente si resta sulle stesse candele, altrimenti si segue l'ultima
      const slip = r && a.time ? indexOf(src, old[Math.min(n - 1, Math.max(0, Math.round(r.to)))].t) - Math.min(n - 1, Math.max(0, Math.round(r.to))) : r && feed ? src.length - n : 0
      a.userAt = 0
      a.candles.setData(src.map(bar)); a.vol?.setData(src.map(vb))
      if (r) a.chart.timeScale().setVisibleLogicalRange({ from: r.from + slip, to: r.to + slip })
    }
    if (a.fitted !== viewKey) { a.fitted = viewKey; a.auto() }
    a.prim.redraw(); a.place()
  }, [bars, dec, viewKey, has])

  // ---------- tempo reale: candela in corso, linea del prezzo e conto alla rovescia, senza ridisegnare la pagina ----------
  useEffect(() => {
    if (!feed || !has) return
    const a = api.current, quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0, timer = 0
    const put = (b, c) => a.candles.update({ time: tz(b.t), open: b.o, high: b.h, low: b.l, close: Math.min(b.h, Math.max(b.l, c)) })
    const show = c => { a.shown = c; put(a.bars.at(-1), c); a.priceLines.get('_ora')?.applyOptions({ price: c }) }
    const onLive = s => {
      if (!a.chart || !a.bars?.length || !s?.bar) return
      const old = a.bars, next = mergeBars(old, s.bar)
      if (next === old) return
      cancelAnimationFrame(raf)
      if (next.length > old.length) put(old.at(-1), old.at(-1).c) // la candela finita resta alla sua chiusura
      const from = a.shown ?? old.at(-1).c, b = next.at(-1), to = b.c, t0 = performance.now()
      a.bars = next
      const step = t => {
        if (!a.chart) return
        const k = quiet ? 1 : Math.min(1, Math.max(0, (t - t0) / 300))
        show(k === 1 ? to : from + (to - from) * (1 - (1 - k) ** 3))
        if (k < 1) raf = requestAnimationFrame(step)
        else { a.vol?.update({ time: tz(b.t), value: b.v || 0, color: rgba(b.c >= b.o ? C.long : C.short, 0.28) }); a.lines = a.lines?.map(l => (l.id === '_ora' ? { ...l, price: to } : l)); a.place() }
      }
      raf = requestAnimationFrame(step)
    }
    const beat = () => { a.clock = feed.timed() ? countdown(feed.time()) : null; a.prim?.redraw(); timer = setTimeout(beat, 1005 - (feed.time() % 1000)) }
    const off = feed.subscribe(onLive)
    beat()
    return () => { off(); cancelAnimationFrame(raf); clearTimeout(timer); a.clock = null }
  }, [feed, has])

  useEffect(() => { const a = api.current; a.layer = layer; a.prim?.redraw() }, [layer])

  // linee di prezzo: si aggiungono, spostano o tolgono una per una
  useEffect(() => {
    const a = api.current
    if (!a.candles) return
    // il prezzo attuale è una linea come le altre: quella della libreria, a vista spostata, mostra il valore dell'ultima candela visibile
    const list = [...(has && now ? [{ id: '_ora', price: feed ? a.shown ?? bars.at(-1).c : bars.at(-1).c, color: C.gold, dot: true }] : []), ...(lines || [])].filter(l => l.price > 0), keep = new Set(list.map(l => l.id))
    a.lines = list
    for (const [id, l] of a.priceLines) if (!keep.has(id)) { a.candles.removePriceLine(l); a.priceLines.delete(id) }
    for (const l of list) {
      const o = { price: l.price, color: l.color, lineWidth: l.width || 1, lineStyle: l.dot ? LineStyle.Dotted : l.dash ? LineStyle.Dashed : LineStyle.Solid, title: '', axisLabelVisible: !(feed && l.id === '_ora'), axisLabelColor: l.color, axisLabelTextColor: C.ink }
      const cur = a.priceLines.get(l.id)
      if (cur) cur.applyOptions(o); else a.priceLines.set(l.id, a.candles.createPriceLine(o))
    }
    a.place?.()
  }, [lines, bars, has, now])

  // porta in vista le candele di un segnale, solo se non si vedono già
  useEffect(() => {
    const a = api.current
    if (!reveal || !a.bars?.length) return
    const go = () => {
      const r = a.chart?.timeScale().getVisibleLogicalRange()
      if (!r) return
      const i = indexOf(a.bars, reveal), w = r.to - r.from
      if (i > r.from + w * 0.12 && i < r.to - w * 0.06) return
      a.chart.timeScale().setVisibleLogicalRange({ from: i - w * 0.6, to: i + w * 0.4 }); a.time = true; setCustom(true)
    }
    const id = setTimeout(go, 60)
    return () => clearTimeout(id)
  }, [reveal, has])

  // ---------- attivo, tutto schermo ----------
  useEffect(() => { const a = api.current; a.chart?.applyOptions(gestures(active)); if (!active) a.chart?.clearCrosshairPosition() }, [active])
  useEffect(() => {
    if (!touched) return
    const y0 = window.scrollY, out = e => { if (!box.current?.contains(e.target)) setTouched(false) }, scr = () => { if (Math.abs(window.scrollY - y0) > 40) setTouched(false) }
    document.addEventListener('pointerdown', out, true); window.addEventListener('scroll', scr, { passive: true })
    return () => { document.removeEventListener('pointerdown', out, true); window.removeEventListener('scroll', scr) }
  }, [touched])
  useEffect(() => {
    if (!full) return
    const o = document.documentElement.style.overflow, esc = e => { if (e.key === 'Escape' && !document.querySelector('.sheet-bg.see')) { e.stopImmediatePropagation(); setFull(false) } }
    document.documentElement.style.overflow = 'hidden'; window.addEventListener('keydown', esc, true)
    return () => { document.documentElement.style.overflow = o; window.removeEventListener('keydown', esc, true) }
  }, [full])
  const wake = useCallback(e => { if (!api.current.tapAt?.(e.clientX, e.clientY)) setTouched(true) }, [])

  return (
    <div ref={box} className={`chart ${active ? 'is-active' : ''} ${full ? 'is-full' : ''} ${lifted ? 'is-lifted' : ''} ${picking ? 'is-picking' : ''}`} onPointerDown={() => { if (fine()) setTouched(true) }}>
      <div className="chart-tools">
        <div className="chart-tools-in">{tools}</div>
        <button type="button" className="icon-btn" onClick={() => setFull(f => !f)} aria-label={full ? 'Esci da tutto schermo' : 'Grafico a tutto schermo'}><Icon name={full ? 'shrink' : 'expand'} size={18} /></button>
      </div>
      <div className="chart-area" role="group" aria-label={label}>
        <div ref={host} className="chart-host" />
        <div ref={edges} className="chart-edges" aria-hidden="true" />
        {!active && has && <button type="button" className="chart-veil" onClick={wake} aria-label="Attiva il grafico" />}
        {!has && <div className="empty">{empty || 'Carico le candele…'}</div>}
        {custom && has && <button type="button" className="chart-auto" onClick={() => api.current.auto?.()} aria-label="Torna alla vista normale">Auto</button>}
      </div>
    </div>
  )
}

// Linee del grafico scritte sotto, non sopra le candele: ogni voce la accende o la spegne
export function LineKeys({ items, off, onToggle }) {
  return (
    <div className="line-keys">
      {items.map(l => <button key={l.id} type="button" className={off.includes(l.id) ? '' : 'on'} aria-pressed={!off.includes(l.id)} onClick={() => onToggle(l.id)}><i style={{ background: l.color }} className={l.dash ? 'dash' : ''} /><span>{l.label}</span><b>{l.text}</b></button>)}
    </div>
  )
}
