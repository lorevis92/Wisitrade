// Grafico a candele da 1 minuto della giornata di un trade simulato: entrata, uscita, stop e livello più vicino.
import { useEffect, useMemo, useState } from 'react'
import ChartFrame, { LineKeys } from './ChartFrame.jsx'
import Sheet from './Sheet.jsx'
import { load as recall, save } from '../lib/store.js'
import { C } from '../lib/theme.js'
import { get, fmtPrice, fmtSigned } from '../lib/api.js'
import { dayFmt, hm } from './StrategyForm.jsx'

const DAY_OFF = ['level', 'liq', 'half']

export default function TradeChart({ trade, onClose }) {
  const [off, setOff] = useState(() => recall('simChartOff', DAY_OFF))
  const [bars, setBars] = useState(null)
  const [err, setErr] = useState(null)

  useEffect(() => {
    let alive = true
    setBars(null); setErr(null)
    get(`/api/sim/day?symbol=${trade.symbol}&day=${trade.day}&ex=${trade.ex || 'bitunix'}`).then(j => alive && setBars(j.bars)).catch(e => alive && setErr(e.message))
    return () => { alive = false }
  }, [trade.symbol, trade.day])

  const items = useMemo(() => [
    ['entry', trade.entry, C.ivory, 'Entrata'], ['exit', trade.exit, trade.pnl >= 0 ? C.long : C.short, 'Uscita'], ['stop', trade.stop, C.short, 'Stop', true],
    trade.stopEnd && Math.abs(trade.stopEnd - trade.stop) > 1e-9 && ['stopEnd', trade.stopEnd, C.warn, 'Stop ridotto', true], trade.level && ['level', trade.level.p, C.goldLight, trade.level.t, true],
    trade.half && ['half', trade.half.px, C.gold, 'Metà chiusa', true], trade.liq && ['liq', trade.liq, '#FF7A3D', 'Liquidazione'],
  ].filter(Boolean).map(([id, price, color, label, dash]) => ({ id, price, color, label, dash, text: fmtPrice(price) })), [trade])
  const lines = useMemo(() => items.filter(l => !off.includes(l.id)), [items, off])
  const layer = useMemo(() => {
    const min = t => Math.floor(t / 60000) * 60000, exitBar = trade.reason === 'chiusura' ? trade.closed_at : trade.closed_at - 60000
    return { dots: [{ t: min(trade.opened_at), up: trade.side < 0, color: trade.side > 0 ? C.long : C.short }, { t: min(exitBar), up: trade.side > 0, color: trade.pnl >= 0 ? C.long : C.short, hollow: true }] }
  }, [trade])
  // dal quarto d'ora prima dell'entrata a mezz'ora dopo l'uscita
  const view = useMemo(() => ({ from: trade.opened_at - 15 * 60000, to: trade.closed_at + 30 * 60000 }), [trade])

  return (
    <Sheet wide onClose={onClose} title={<>{trade.symbol} <span className={`pill ${trade.side > 0 ? 'long' : 'short'}`}>{trade.side > 0 ? 'Long' : 'Short'}</span></>}
      sub={`${dayFmt(trade.day, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })} · Simulazione`}>
        <div className="pos-grid mono" style={{ marginTop: 10 }}>
          <span>entrata {hm(trade.opened_at)}<br /><b>{fmtPrice(trade.entry)}</b></span>
          <span>uscita {hm(trade.closed_at)}<br /><b>{fmtPrice(trade.exit)}</b></span>
          <span>stop<br /><b>{fmtPrice(trade.stop)}</b></span>
          <span>risultato<br /><b className={trade.pnl >= 0 ? 'up' : 'down'}>{fmtSigned(trade.pnl)} ({fmtSigned(trade.pct)}%)</b></span>
        </div>
        <div className="note">{trade.reason}{trade.level ? ` · livello più vicino: ${trade.level.t} ${fmtPrice(trade.level.p)}` : ' · nessun livello davanti'} · margine {trade.margin.toFixed(0)} USDT × {trade.leverage}x{trade.liq ? ` · liquidazione ${fmtPrice(trade.liq)}` : ''}</div>
        {trade.fees !== undefined && <div className="note">costi: commissioni {trade.fees.toFixed(2)}{trade.funding ? ` · funding ${trade.funding.toFixed(2)}` : ''}{trade.slip ? ` · slittamento ${trade.slip.toFixed(2)}` : ''} USDT{trade.signal && Math.abs(trade.signal - trade.entry) > 1e-9 ? ` · segnale a ${fmtPrice(trade.signal)}` : ''}</div>}
        <ChartFrame volume tip now={false} bars={bars} dec={trade.entry >= 100 ? 2 : trade.entry >= 1 ? 3 : 5} layer={layer} lines={lines} view={view} viewKey={trade.id} label="Candele della giornata"
          empty={err ? `Grafico non disponibile: ${err}` : bars && !bars.length ? 'Nessuna candela archiviata per questo giorno.' : null} />
        <LineKeys items={items} off={off} onToggle={k => setOff(o => { const n = o.includes(k) ? o.filter(x => x !== k) : [...o, k]; save('simChartOff', n); return n })} />
        <p className="note">Candele da 1 minuto del perpetual {trade.ex === 'bitget' ? 'Bitget' : 'Bitunix'}, dalle 9:00 alle 16:30 di New York (orari in ora locale). Pallino pieno = entrata, vuoto = uscita.</p>
    </Sheet>
  )
}
