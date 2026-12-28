// Grafico della sezione Liquidità (base e gesti in ChartFrame.jsx). Vista pulita: candele, range attuale, livello più vicino sopra
// e sotto, segnali ancora attivi come pallini (sotto la candela = long, sopra = short). Filtri ricordati sul dispositivo.
// Entrata, stop e target compaiono solo per il segnale scelto o l'ordine che stai preparando, e non cambiano mai la scala.
import { useMemo, useState } from 'react'
import ChartFrame from './ChartFrame.jsx'
import { load, save } from '../lib/store.js'
import { fmtPrice, fmtSigned } from '../lib/api.js'
import { PHASES } from '@shared/liquidity.js'
import { C, rgba } from '../lib/theme.js'

const FILTERS = [['range', 'Range'], ['livelli', 'Livelli'], ['segnali', 'Segnali'], ['passati', 'Passati']]
export const sigKey = g => g && (g.id || `${g.t}|${g.kind}|${g.side}`)

export default function LiqChart({ data, sel, draft, plan, pick, onPick, onSignal, at, lifted, levels, trade }) {
  const [f, setF] = useState(() => ({ range: true, livelli: true, segnali: true, passati: false, ...load('liqChart', {}) }))
  const flip = k => setF(x => { const y = { ...x, [k]: !x[k] }; save('liqChart', y); return y })
  const bars = useMemo(() => (data ? (data.live ? [...data.bars, data.live] : data.bars) : null), [data])
  const last = bars?.at(-1).c || 0, dec = last >= 1000 ? 1 : last >= 100 ? 2 : last >= 1 ? 3 : 5
  const layer = useMemo(() => {
    if (!data) return null
    const boxes = [], segs = [], dots = []
    const range = (r, now) => {
      const col = r.manual ? C.mine : C.slate, b = now ? null : r.end
      boxes.push({ a: r.from, b, lo: r.bot.hi, hi: r.top.lo, fill: rgba(col, now ? 0.07 : 0.035) })
      for (const e of [r.top, r.bot]) boxes.push({ a: r.from, b, lo: e.lo, hi: e.hi, fill: rgba(col, now ? 0.34 : 0.13) })
    }
    if (f.passati) for (const r of data.past || []) if (r.end > data.bars[0].t) range(r, false)
    if (f.range) for (const r of data.ranges) range(r, true)
    if (f.livelli) {
      const edge = z => (z.side > 0 ? z.hi : z.lo)
      const mine = data.zones.filter(z => z.manual && !z.range && !levels.includes(z))
      for (const z of [...levels.filter(Boolean), ...mine]) segs.push({ a: z.from, p: edge(z), color: z.manual ? C.mine : C.goldLight, dash: !(z.w >= 3), w: z.w >= 3 ? 1.5 : 1 })
    }
    const k = sigKey(sel)
    for (const g of [...data.signals, ...data.warm]) {
      const on = sigKey(g) === k
      if (g.outcome ? !(f.passati || on) : !(f.segnali || on)) continue
      dots.push({ id: sigKey(g), g, t: g.t, up: g.side < 0, color: g.side > 0 ? C.long : C.short, dim: !!g.outcome, on })
    }
    if (f.segnali) for (const p of data.pend) dots.push({ t: p.t, up: p.side > 0, color: C.goldLight, hollow: true })
    return { boxes, segs, dots }
  }, [data, f, sel, levels])
  const lines = useMemo(() => {
    const s = plan || (sel && { entry: sel.entry, stop: sel.stop, target: sel.targets[0].p }), out = []
    // posizione aperta: entrata, stop di adesso, pareggio netto e target (se non stai guardando un segnale o preparando un ordine)
    if (!s && trade) out.push({ id: 'entry', price: trade.entry, color: C.ivory, dash: true }, { id: 'stop', price: trade.stop, color: C.short }, { id: 'target', price: trade.target, color: C.long, dash: !!trade.rule }, ...(trade.be && trade.phase === 'attesa' ? [{ id: 'be', price: trade.be, color: C.gold, dash: true }] : []))
    if (s) out.push({ id: 'entry', price: s.entry, color: C.ivory, dash: true }, { id: 'stop', price: s.stop, color: C.short }, { id: 'target', price: s.target, color: C.long })
    if (draft) out.push(...['top', 'bottom', 'p'].map(k => ({ id: `d-${k}`, price: draft[k], color: C.mine })))
    return out
  }, [plan, sel, draft, trade])
  const view = useMemo(() => (at ? { from: at - 60 * 300000 * (data?.tf === '15m' ? 3 : 1), to: at + 30 * 300000 * (data?.tf === '15m' ? 3 : 1) } : null), [at, data?.tf])
  const T = !plan && !sel && trade
  return (<>
    <ChartFrame bars={bars} dec={dec} layer={layer} lines={lines} view={view} viewKey={data ? `${data.symbol}|${data.tf}|${at || ''}` : ''} reveal={sel?.t || null} lifted={lifted}
      picking={!!pick} onPick={onPick} onDot={d => onSignal(d.g)} label="Candele con range, livelli e segnali"
      tools={FILTERS.map(([k, t]) => <button key={k} type="button" className={`chip mini ${f[k] ? 'active' : ''}`} aria-pressed={f[k]} onClick={() => flip(k)}>{t}</button>)} />
    {T && <div className="line-keys">{[['Entrata', C.ivory, T.entry, 1], ['Stop', C.short, T.stop], ...(T.be && T.phase === 'attesa' ? [['Pareggio', C.gold, T.be, 1]] : []), ['Target', C.long, T.target, T.rule]].map(([n, c, v, d]) => <span className="key" key={n}><i style={{ background: c }} className={d ? 'dash' : ''} /><span>{n}</span><b>{fmtPrice(v)}</b></span>)}{T.rule && <span className="key"><span>{T.hand ? 'In mano a te' : PHASES[T.phase]}</span>{T.locked !== null && <b className="up">{fmtSigned(T.locked)} USDT bloccati</b>}</span>}</div>}
  </>)
}
