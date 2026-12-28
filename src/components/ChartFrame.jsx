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
//  tags    [{ id, name, price, color, dash, drag }] solo in Liquidità: linee con nome e prezzo in un'etichetta sul bordo destro, mai
//          sovrapposte (lib/tags.js); se si spostano, un trattino le collega alla loro linea. Fuori dalla vista diventano una freccia sul
//          bordo: toccandola il grafico torna a comprenderla. drag = si trascina, e chiama onDrag(id, prezzo, finito)
//  fitKey  cosa si è aperto (segnale, ordine, posizione): quando cambia la scala si adatta UNA volta per far entrare tutte le etichette
//  lifted  pannello aperto sotto (Sheet con see): il grafico occupa lo schermo che resta ed è sempre attivo
//  onDot(dot) segnale toccato · onPick(prezzo) con picking attivo
import { useCallback, useEffect, useRef, useState } from 'react'
import { createChart, CandlestickSeries, HistogramSeries, LineStyle, CrosshairMode, TrackingModeExitMode } from 'lightweight-charts'
import Icon from './Icon.jsx'
import { attachTip } from './chartTip.js'
import { useBackClose } from '../lib/backClose.js'
import { C, FONT, rgba } from '../lib/theme.js'
import { mergeBars, countdown } from '../lib/liveFeed.js'
import { layoutTags, priceBlock, roomFor } from '../lib/tags.js'
import { lockPage } from '../lib/lock.js'

const tz = t => Math.floor(t / 1000) - new Date(t).getTimezoneOffset() * 60
const TAG_PAD = 96 // spazio vuoto a destra per i nomi: non stanno sopra le candele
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
            if (d.trade) { // entrata (pieno) e uscita (vuoto) di un trade della Prova: rombo al suo prezzo
              const s = d.on ? 7 : 5.5
              ctx.beginPath(); ctx.moveTo(x, edge - s); ctx.lineTo(x + s, edge); ctx.lineTo(x, edge + s); ctx.lineTo(x - s, edge); ctx.closePath()
              ctx.fillStyle = d.hollow ? C.ink : d.color; ctx.fill(); ctx.lineWidth = d.hollow ? 2 : 1.5; ctx.strokeStyle = d.hollow ? d.color : C.ink; ctx.stroke()
              a.hits.push({ x, y: edge, d })
              continue
            }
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
  return { priceAxisViews: () => (a.feed ? live : none), attached(p) { request = p.requestUpdate }, detached() { request = null }, updateAllViews() { a.tagsSoon?.() }, paneViews: () => [back, front], redraw: () => request?.() }
}

export default function ChartFrame({ bars, dec = 2, volume = false, layer = null, lines = null, view = null, viewKey = '', reveal = null, onDot = null, onPick = null, picking = false, tip = false, now = true, tools = null, feed = null, tags = null, fitKey = '', onDrag = null, lifted = false, label = 'Grafico', empty = null }) {
  const box = useRef(null), host = useRef(null), edges = useRef(null), tagBox = useRef(null), api = useRef({})
  const [touched, setTouched] = useState(false), [full, setFull] = useState(false), [custom, setCustom] = useState(false)
  const active = touched || full || picking || (lifted && !!feed)
  const has = !!bars?.length
  Object.assign(api.current, { feed, tags, onDrag, onDot, onPick, picking, active, view, tipOn: tip })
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
      // tenendo fermo il dito si legge il prezzo di una candela; staccandolo si torna subito a trascinare (se no il trascinamento dopo non si muove)
      ...(a.feed ? { trackingMode: { exitMode: TrackingModeExitMode.OnTouchEnd } } : {}),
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
      const W = chart.timeScale().width(), pad = a.tags?.length && W > 200 ? Math.min(0.45, (a.tagW || TAG_PAD) / W) : 0 // quota di larghezza per le etichette
      const r = !v && pad ? { from: Math.max(-2, last - VISIBLE * (1 - pad)), to: last + 1 + VISIBLE * pad } : v ? { from: indexOf(a.bars, v.from), to: v.to >= a.bars[last].t ? last + 4 : indexOf(a.bars, v.to) } : { from: Math.max(-2, last - VISIBLE), to: last + 4 }
      chart.timeScale().setVisibleLogicalRange(r)
    }
    // prezzi da far entrare nella scala oltre alle candele: fissati quando si apre qualcosa, non seguono le linee che si spostano
    a.wantAll = () => { const l = (a.tags || []).map(t => t.price); a.want = l.length ? { lo: Math.min(...l), hi: Math.max(...l) } : null; a.scale() }
    a.scale = () => candles.applyOptions({ autoscaleInfoProvider: base => { const r = base(), w = a.want; return r?.priceRange && w ? { ...r, priceRange: { minValue: Math.min(r.priceRange.minValue, w.lo), maxValue: Math.max(r.priceRange.maxValue, w.hi) } } : r } })
    a.include = prices => {
      const lo = Math.min(...prices), hi = Math.max(...prices), ps = chart.priceScale('right', 0), r = priceMoved() ? ps.getVisibleRange() : null
      a.want = a.want ? { lo: Math.min(a.want.lo, lo), hi: Math.max(a.want.hi, hi) } : { lo, hi }
      a.scale()
      if (r && (lo < r.from || hi > r.to)) { const x = Math.min(lo, r.from), y = Math.max(hi, r.to), m = (y - x) * 0.09; ps.setVisibleRange({ from: lo < r.from ? x - m : x, to: hi > r.to ? y + m : y }) }
      a.place(); a.tagsSoon()
    }
    a.auto = () => { if (a.tags) a.wantAll(); for (const p of chart.panes()) p.priceScale('right').applyOptions({ autoScale: true }); a.time = false; a.fit(); setCustom(false); a.place() }
    const priceMoved = () => !chart.priceScale('right', 0).options().autoScale
    const check = () => setCustom(!!(a.time || priceMoved()))

    // etichette con nome: posizione ricalcolata a ogni ridisegno del grafico
    let rafT = 0
    a.placeTags = () => {
      const box = tagBox.current, h = chart.panes()[0]?.getHeight() || 0
      if (!box || !a.tags?.length || !h || !a.bars?.length) return
      const y = p => candles.priceToCoordinate(p), ny = a.shown > 0 ? y(a.shown) : null, w = chart.priceScale('right', 0).width()
      const block = priceBlock(ny, h), at = layoutTags(a.tags.slice(0, Math.max(1, roomFor(block, h))).map(t => ({ id: t.id, y: y(t.price) ?? 0 })), block, h)
      box.style.setProperty('--axis', `${w}px`)
      for (const el of box.children) {
        if (el.dataset.links) continue
        const p = at[el.dataset.id], ly = el.dataset.line ? y(a.tags.find(t => t.id === el.dataset.line)?.price) : null
        if (el.dataset.line) { el.hidden = !(ly > 0 && ly < h); el.style.transform = `translateY(${ly}px)`; continue }
        const link = box.querySelector(`path[data-to="${el.dataset.id}"]`)
        if (!p) { el.style.visibility = 'hidden'; link?.setAttribute('d', ''); continue }
        el.style.transform = `translateY(${p.y}px)`; el.dataset.out = p.out || ''; el.style.visibility = 'visible'
        const ty = y(a.tags.find(t => t.id === el.dataset.id)?.price), x = box.clientWidth - el.offsetWidth - 1
        link?.setAttribute('d', !p.out && Math.abs(ty - p.y) > 2 ? `M${x - 16} ${ty}h4L${x} ${p.y}` : '')
      }
    }
    a.tagsSoon = () => { if (a.tags?.length) { cancelAnimationFrame(rafT); rafT = requestAnimationFrame(a.placeTags) } }

    // valore delle linee fuori scala: freccia sul bordo dell'asse, impilate
    let raf = 0
    a.place = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const box = edges.current, h = chart.panes()[0]?.getHeight() || 0
        if (!box || !h || !a.bars?.length) return
        const top = candles.coordinateToPrice(0), low = candles.coordinateToPrice(h), out = (a.lines || []).filter(l => !l.tag && (l.price > top || l.price < low))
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
      offTip(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(rafT); chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange)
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
    const show = c => { a.shown = c; a.tagsSoon?.(); put(a.bars.at(-1), c); a.priceLines.get('_ora')?.applyOptions({ price: c }) }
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
    const list = [...(has && now ? [{ id: '_ora', price: feed ? a.shown ?? bars.at(-1).c : bars.at(-1).c, color: C.gold, dot: true }] : []), ...(lines || []), ...(tags || []).map(t => ({ ...t, id: `tag-${t.id}`, tag: true }))].filter(l => l.price > 0), keep = new Set(list.map(l => l.id))
    a.lines = list
    for (const [id, l] of a.priceLines) if (!keep.has(id)) { a.candles.removePriceLine(l); a.priceLines.delete(id) }
    for (const l of list) {
      const o = { price: l.price, color: l.color, lineWidth: l.width || 1, lineStyle: l.dot ? LineStyle.Dotted : l.dash ? LineStyle.Dashed : LineStyle.Solid, title: '', axisLabelVisible: !l.tag && !(feed && l.id === '_ora'), axisLabelColor: l.color, axisLabelTextColor: C.ink }
      const cur = a.priceLines.get(l.id)
      if (cur) cur.applyOptions(o); else a.priceLines.set(l.id, a.candles.createPriceLine(o))
    }
    a.place?.(); a.tagsSoon?.()
  }, [lines, tags, bars, has, now])
  // spazio a destra per le etichette quando compaiono, solo se non hai spostato la vista
  const names = (tags || []).map(t => t.id).join()
  useEffect(() => {
    const a = api.current
    if (!tags || !a.chart) return
    a.tagW = names ? Math.max(0, ...[...tagBox.current.querySelectorAll('.tag')].map(el => el.offsetWidth)) - a.chart.priceScale('right', 0).width() + 24 : 0
    if (has && !a.time) { a.userAt = 0; a.fit?.() }
  }, [names, has])
  // si è aperto qualcosa: una volta sola la scala fa entrare tutte le linee. Tornando a una posizione già vista, la vista spostata da me resta
  useEffect(() => {
    const a = api.current
    if (!tags || !a.chart) return
    a.seen ||= new Set()
    if (a.fitDone !== fitKey) { a.want = null; a.fitDone = null; if (!names) a.scale() }
    if (!names || !has || a.fitDone === fitKey) return
    a.fitDone = fitKey
    const moved = !a.chart.priceScale('right', 0).options().autoScale
    if (moved && a.seen.has(fitKey)) return
    a.seen.add(fitKey); a.include(tags.map(t => t.price))
  }, [fitKey, names, has])
  // trascinamento di un'etichetta (o della sua linea, con il mouse)
  const grab = id => e => {
    const a = api.current
    if (e.button || !a.onDrag) return
    e.preventDefault(); e.stopPropagation()
    const el = e.currentTarget, r = host.current.getBoundingClientRect(), h = a.chart.panes()[0].getHeight(), off = e.clientY - r.top - (a.candles.priceToCoordinate(a.tags.find(t => t.id === id).price) ?? e.clientY - r.top)
    const price = ev => a.candles.coordinateToPrice(Math.max(2, Math.min(h - 2, ev.clientY - r.top - (Math.abs(off) < 60 ? off : 0))))
    let moved = false
    a.dragged = 0
    el.setPointerCapture(e.pointerId)
    let last = 0 // gesto interrotto dal telefono: vale l'ultimo punto toccato, non le coordinate vuote dell'interruzione
    const mv = ev => { if (!moved && Math.abs(ev.clientY - e.clientY) < 4) return; moved = true; a.dragged = Date.now(); const p = last = price(ev); if (p > 0) a.onDrag(id, Number(p.toFixed(a.dec)), false) }
    const up = ev => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); if (moved) { const p = ev.type === 'pointercancel' ? last : price(ev); if (p > 0) a.onDrag(id, Number(p.toFixed(a.dec)), true) } }
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
  }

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
    const free = feed ? lockPage() : null
    document.documentElement.style.overflow = 'hidden'; window.addEventListener('keydown', esc, true)
    return () => { free?.(); document.documentElement.style.overflow = o; window.removeEventListener('keydown', esc, true) }
  }, [full])
  const wake = useCallback(e => { if (!api.current.tapAt?.(e.clientX, e.clientY)) setTouched(true) }, [])

  return (
    <div ref={box} className={`chart ${feed ? 'is-liq' : ''} ${active ? 'is-active' : ''} ${full ? 'is-full' : ''} ${lifted ? 'is-lifted' : ''} ${picking ? 'is-picking' : ''}`} onPointerDown={() => { if (fine()) setTouched(true) }}>
      <div className="chart-tools">
        <div className="chart-tools-in">{tools}</div>
        <button type="button" className="icon-btn" onClick={() => setFull(f => !f)} aria-label={full ? 'Esci da tutto schermo' : 'Grafico a tutto schermo'}><Icon name={full ? 'shrink' : 'expand'} size={18} /></button>
      </div>
      <div className="chart-area" role="group" aria-label={label}>
        <div ref={host} className="chart-host" />
        <div ref={edges} className="chart-edges" aria-hidden="true" />
        {tags?.length > 0 && <div ref={tagBox} className="chart-tags">
          <svg data-links="1" aria-hidden="true">{tags.map(t => <path key={t.id} data-to={t.id} stroke={t.color} />)}</svg>
          {tags.filter(t => t.drag).map(t => <i key={`l-${t.id}`} className="tag-line" data-line={t.id} onPointerDown={grab(t.id)} />)}
          {tags.map(t => <div key={t.id} data-id={t.id} className={`tag ${t.drag ? 'drag' : ''}`} style={{ '--c': t.color }} onPointerDown={t.drag ? grab(t.id) : undefined} onClick={e => { const a = api.current; if (e.currentTarget.dataset.out && Date.now() - (a.dragged || 0) > 400) a.include([t.price]) }}><span>{t.name}</span><b>{t.price.toFixed(dec)}</b></div>)}
        </div>}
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
