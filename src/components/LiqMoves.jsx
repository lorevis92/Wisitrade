// Spostamenti dello stop di un trade (Prova e Reale): quando il prezzo ha superato la soglia, quando lo stop si è mosso e il ritardo
import { fmtPrice } from '../lib/api.js'

const hour = t => new Date(t).toLocaleTimeString('it-CH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const secs = ms => `${(Math.max(0, ms) / 1000).toFixed(1).replace('.', ',')} s`
const px = v => (typeof v === 'object' ? v?.stop : v)
export const closeLag = t => (t.hitAt > 0 ? `toccato ${hour(t.hitAt)}, chiuso ${hour(t.closedAt)} (${secs(t.closedAt - t.hitAt)})` : null)
export const lagText = g => (g?.n ? `medio ${secs(g.sum / g.n)}, massimo ${secs(g.max)}` : null)
export default function LiqMoves({ t }) {
  const l = (t.moves || []).filter(m => px(m.to) > 0 && px(m.to) !== px(m.from))
  if (!l.length) return null
  return (
    <details className="fold liq-moves"><summary>Spostamenti dello stop <small>{l.length}</small></summary>
      {t.lag?.n > 0 && <div className="kv"><span className="sec">Ritardo</span><span className="mono">{lagText(t.lag)}</span></div>}
      {[...l].reverse().map((m, i) => <div className="liq-move" key={`${m.at}${i}`}><b className="mono">{fmtPrice(px(m.to))}</b><span>{m.by === 'app' ? m.cross && !m.est && !m.poll ? <>soglia superata {hour(m.cross)}, mosso {hour(m.at)}</> : <>mosso {hour(m.at)}, {m.est ? 'recuperato da una candela da 1 minuto' : m.poll ? 'prezzo letto ogni secondo, senza flusso' : 'ritardo non registrato'}</> : m.by === 'auto' ? <>tornato automatico {hour(m.at)}</> : <>a mano {hour(m.at)}</>}</span><em>{m.by === 'app' && m.cross && !m.est && !m.poll ? secs(m.at - m.cross) : ''}</em></div>)}
    </details>
  )
}
