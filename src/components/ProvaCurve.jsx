// Curva del saldo della Prova: una linea, un punto per trade, tratteggio al saldo di partenza. Dito o mouse: saldo dopo quel trade.
import { useState } from 'react'
import { fmtUsd } from '../lib/api.js'

export default function ProvaCurve({ curve }) {
  const [i, setI] = useState(null), W = 600, H = 120
  if (curve.length < 3) return null
  const v = curve.map(p => p.v), lo = Math.min(...v), hi = Math.max(...v), k = hi - lo || 1, x = n => n / (v.length - 1) * W, y = a => 8 + (hi - a) / k * (H - 16), p = curve[i ?? v.length - 1]
  const at = e => { const r = e.currentTarget.getBoundingClientRect(); setI(Math.max(0, Math.min(v.length - 1, Math.round((e.clientX - r.left) / r.width * (v.length - 1))))) }
  return (
    <figure className="pv-curve">
      <figcaption><span>Saldo {i === null ? 'adesso' : i === 0 ? 'all\'inizio' : `dopo il trade ${i}, ${new Date(p.t).toLocaleDateString('it-CH', { day: 'numeric', month: 'short' })}`}</span><b>{fmtUsd(p.v)} USDT</b></figcaption>
      <div onPointerMove={at} onPointerDown={at} onPointerLeave={() => setI(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Curva del saldo: da ${fmtUsd(v[0])} a ${fmtUsd(v.at(-1))} USDT, minimo ${fmtUsd(lo)}, massimo ${fmtUsd(hi)}`}>
          <line x1="0" x2={W} y1={y(v[0])} y2={y(v[0])} stroke="var(--border-hi)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          {i !== null && <line x1={x(i)} x2={x(i)} y1="0" y2={H} stroke="var(--text-muted)" vectorEffect="non-scaling-stroke" />}
          <polyline points={v.map((a, n) => `${x(n).toFixed(1)},${y(a).toFixed(1)}`).join(' ')} fill="none" stroke="var(--prova)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {i !== null && <i style={{ left: `${x(i) / W * 100}%`, top: `${y(v[i]) / H * 100}%` }} />}
      </div>
      <div className="pv-ends"><span>minimo {fmtUsd(lo)}</span><span>massimo {fmtUsd(hi)}</span></div>
    </figure>
  )
}
