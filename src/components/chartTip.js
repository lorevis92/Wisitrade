// Ora di New York e prezzi della candela da 1 minuto sotto il mouse (o il dito) nei grafici delle giornate, con i secondi
// (da hh:mm:00 a hh:mm:59). a = stato del grafico (ChartFrame.jsx): legge sempre le candele attuali.
import { fmtPrice } from '../lib/api.js'

const nyTime = t => new Date(t).toLocaleTimeString('it-CH', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', second: '2-digit' })

export function attachTip(chart, box, a) {
  const tip = document.createElement('div')
  tip.className = 'chart-tip'
  tip.hidden = true
  box.appendChild(tip)
  const onMove = p => {
    const b = a.tipOn && p.logical !== undefined && p.point ? a.bars?.[Math.round(p.logical)] : null
    if (!b || p.point.x < 0 || p.point.y < 0) { tip.hidden = true; return }
    tip.innerHTML = `<b>${nyTime(b.t)} – ${nyTime(b.t + 59000)}</b> New York<br>`
      + `apertura ${fmtPrice(b.o)} · massimo ${fmtPrice(b.h)}<br>minimo ${fmtPrice(b.l)} · chiusura ${fmtPrice(b.c)}${b.v !== undefined ? `<br>volume ${+b.v.toFixed(2)}` : ''}`
    tip.hidden = false
    // dal lato opposto a quello guardato: non copre le candele sotto il mirino
    tip.classList.toggle('right', p.point.x < box.clientWidth / 2)
  }
  chart.subscribeCrosshairMove(onMove)
  return () => { chart.unsubscribeCrosshairMove(onMove); tip.remove() }
}
