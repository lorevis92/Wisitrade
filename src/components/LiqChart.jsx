// Grafico della sezione Liquidità: candele chiuse, range e livelli come fasce, sweep, conferme, entrata, stop e target.
// Toccando il grafico: con pick attivo si sceglie un prezzo (disegni, stop, target), altrimenti si apre il segnale di quella candela.
import { useEffect, useRef } from 'react'
import { createChart, CandlestickSeries, LineSeries, BaselineSeries, createSeriesMarkers, LineStyle, CrosshairMode } from 'lightweight-charts'
import { KINDS } from '@shared/liquidity.js'

const C = { up: '#00E5C7', down: '#FF5C7A', warn: '#F5B83D', grid: '#121826', text: '#6B7590', hi: '#E8ECF5', range: '#9AA6C2', mine: '#8B7CFF' }
const tz = t => Math.floor(t / 1000) - new Date(t).getTimezoneOffset() * 60
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})` }
const flat = { priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null }

export default function LiqChart({ data, focus, draft, plan, pick, onPick, onSignal, at }) {
  const box = useRef(null), view = useRef(null), cb = useRef({}), seen = useRef(null)
  cb.current = { pick, onPick, onSignal }
  useEffect(() => {
    const { bars } = data
    if (!box.current || !bars?.length) return
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: C.text, fontFamily: 'DM Mono, monospace', fontSize: 10, attributionLogo: false },
      grid: { vertLines: { color: C.grid }, horzLines: { color: C.grid } }, crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: '#1C2233' }, timeScale: { borderColor: '#1C2233', timeVisible: true, secondsVisible: false, rightOffset: 4 },
      handleScale: { pinch: true, mouseWheel: true, axisPressedMouseMove: true }, handleScroll: { horzTouchDrag: true, vertTouchDrag: false, mouseWheel: false, pressedMouseMove: true },
    })
    const t = bars.map(b => tz(b.t)), last = bars.length - 1, idx = x => { const i = bars.findIndex(b => b.t >= x); return i < 0 ? last : i }
    const dec = bars[last].c >= 1000 ? 1 : bars[last].c >= 100 ? 2 : bars[last].c >= 1 ? 3 : 5
    const extra = [focus?.stop, focus?.targets?.[0]?.p, plan?.stop, plan?.target].filter(x => x > 0)
    const cs = chart.addSeries(CandlestickSeries, {
      upColor: C.up, downColor: C.down, borderVisible: false, wickUpColor: C.up, wickDownColor: C.down, priceFormat: { type: 'price', precision: dec, minMove: 10 ** -dec },
      // entrata, stop e target sempre visibili
      autoscaleInfoProvider: orig => { const r = orig(); if (r?.priceRange && extra.length) { r.priceRange.minValue = Math.min(r.priceRange.minValue, ...extra); r.priceRange.maxValue = Math.max(r.priceRange.maxValue, ...extra) } return r },
    })
    cs.setData(bars.map((b, i) => ({ time: t[i], open: b.o, high: b.h, low: b.l, close: b.c })))
    const band = (a, z, lo, hi, color) => {
      if (z <= a) return
      const s = chart.addSeries(BaselineSeries, { ...flat, baseValue: { type: 'price', price: lo }, topLineColor: 'transparent', bottomLineColor: 'transparent', topFillColor1: color, topFillColor2: color, bottomFillColor1: 'transparent', bottomFillColor2: 'transparent' })
      s.setData(t.slice(a, z + 1).map(x => ({ time: x, value: hi })))
    }
    const line = (a, z, p, color, style = LineStyle.Solid, w = 1) => { if (z > a) chart.addSeries(LineSeries, { ...flat, color, lineWidth: w, lineStyle: style }).setData([{ time: t[a], value: p }, { time: t[z], value: p }]) }
    const drawRange = (r, live) => {
      const a = idx(r.from), z = r.end ? idx(r.end) : last, col = r.manual ? C.mine : C.range
      band(a, z, r.bot.lo, r.top.hi, rgba(col, live ? 0.07 : 0.035))
      for (const e of [r.top, r.bot]) { band(a, z, e.lo, e.hi, rgba(col, live ? 0.3 : 0.12)) }
    }
    for (const r of data.past || []) if (r.end > bars[0].t) drawRange(r, false)
    for (const r of data.ranges) drawRange(r, true)
    for (const s of [1, -1]) data.zones.filter(z => z.side === s && !z.range).slice(0, 4).forEach((z, i) => {
      const p = s > 0 ? z.hi : z.lo, col = z.manual ? C.mine : C.warn
      line(idx(z.from), last, p, rgba(col, z.w >= 3 ? 0.85 : 0.45), z.w >= 3 ? LineStyle.Solid : LineStyle.Dashed)
      if (i < 2) cs.createPriceLine({ price: p, color: rgba(col, 0.01), lineWidth: 1, title: z.names[0], axisLabelVisible: false, axisLabelTextColor: C.text })
    })
    const marks = []
    for (const g of [...data.warm, ...data.signals]) {
      const i = bars.findIndex(b => b.t === g.t), j = bars.findIndex(b => b.t === g.sweepT)
      if (i < 0) continue
      const col = g.warm ? C.text : g.side > 0 ? C.up : C.down, mine = focus && (focus.id ? focus.id === g.id : focus.t === g.t)
      if (j >= 0 && ['sweep', 'falso'].includes(g.kind)) marks.push({ time: t[j], position: g.side > 0 ? 'belowBar' : 'aboveBar', color: C.warn, shape: 'circle', size: 0.6, text: mine ? 'sweep' : '' })
      marks.push({ time: t[i], position: g.side > 0 ? 'belowBar' : 'aboveBar', color: col, shape: g.side > 0 ? 'arrowUp' : 'arrowDown', size: mine ? 1.6 : 1, text: mine ? `${KINDS[g.kind].label} ${g.grade}` : g.grade })
    }
    for (const p of data.pend) { const i = bars.findIndex(b => b.t === p.t); if (i >= 0) marks.push({ time: t[i], position: p.side > 0 ? 'aboveBar' : 'belowBar', color: C.warn, shape: 'circle', size: 0.8, text: 'in corso' }) }
    createSeriesMarkers(cs, marks.sort((a, b) => a.time - b.time))
    const pl = (price, color, title, style = LineStyle.Solid) => price > 0 && cs.createPriceLine({ price, color, lineWidth: 2, lineStyle: style, title, axisLabelVisible: true })
    const show = plan || (focus && { entry: focus.entry, stop: focus.stop, target: focus.targets[0].p, target2: focus.targets[1]?.p })
    if (show) { pl(show.entry, C.hi, 'entrata', LineStyle.Dashed); pl(show.stop, C.down, 'stop'); pl(show.target, C.up, 'target'); pl(show.target2, rgba(C.up, 0.6), 'target 2', LineStyle.Dotted) }
    if (draft) { pl(draft.top, C.mine, 'bordo alto'); pl(draft.bottom, C.mine, 'bordo basso'); pl(draft.p, C.mine, 'livello') }
    chart.subscribeClick(p => {
      if (!p.point) return
      if (cb.current.pick) { const v = cs.coordinateToPrice(p.point.y); if (v > 0) cb.current.onPick(Number(v.toFixed(dec + 1))); return }
      const all = [...data.signals, ...data.warm], i = p.time !== undefined ? t.indexOf(p.time) : -1
      const hit = i < 0 ? null : all.map(g => [g, Math.min(Math.abs(bars.findIndex(b => b.t === g.t) - i), Math.abs(bars.findIndex(b => b.t === g.sweepT) - i))]).filter(x => x[1] <= 2).sort((a, b) => a[1] - b[1])[0]
      if (hit) cb.current.onSignal(hit[0])
    })
    // posizione iniziale: il punto della notifica, oppure le ultime candele; poi resta dove l'hai messa
    const key = `${data.symbol}|${data.tf}|${focus?.t || at || ''}`, target = focus?.t || at
    if (seen.current !== key || !view.current) { const m = target ? idx(target) : last; view.current = { from: Math.max(-2, m - (target ? 70 : 110)), to: Math.min(last + 5, m + (target ? 35 : 5)) }; seen.current = key }
    chart.timeScale().setVisibleLogicalRange(view.current)
    return () => { view.current = chart.timeScale().getVisibleLogicalRange() || view.current; chart.remove() }
  }, [data, focus, draft, plan, at])
  return <div ref={box} className={`chart-box ${pick ? 'picking' : ''}`} />
}
