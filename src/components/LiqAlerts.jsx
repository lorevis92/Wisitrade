// Notifiche per titolo: un interruttore per ogni titolo seguito, tutti in un posto solo. Spegnere un titolo ferma solo le notifiche dei suoi segnali:
// l'app continua a cercarli e a registrarli. Posizioni e ordini avvisano sempre. I filtri (voto, comportamenti) stanno in «Notifiche di…» di ogni titolo (LiqNotices.jsx).
import { useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import Sheet from './Sheet.jsx'
import { post } from '../lib/api.js'
import { shortOf } from '@shared/titles.js'

const how = x => (!x.watch.kinds.length ? 'nessun tipo di segnale scelto' : `${{ A: 'solo voto A', B: 'voto A e B', C: 'tutti i voti' }[x.watch.minGrade]}${x.usa ? (x.watch.closed ? ', anche a borsa chiusa' : ', a borsa USA aperta') : ''}`)
export function AlertsLine({ list, onOpen }) {
  const n = list.filter(x => x.watch.alerts).length
  return <button className="liq-alerts" onClick={onOpen}><span>Notifiche <b>{!n ? 'spente su tutti i titoli' : n === list.length ? 'accese su tutti i titoli' : `accese su ${n} titoli su ${list.length}`}</b></span><em>Scegli</em></button>
}
export default function AlertsSheet({ list, onClose, reload }) {
  const { pushOn } = useApp()
  const [mine, setMine] = useState({}), [err, setErr] = useState(null), line = useRef(Promise.resolve()) // un salvataggio alla volta, nell'ordine dei tocchi
  const on = x => mine[x.symbol] ?? x.watch.alerts, n = list.filter(on).length
  const save = alerts => {
    setErr(null); setMine(m => ({ ...m, ...alerts }))
    line.current = line.current.then(() => post('/api/liq/alerts', { alerts })).then(reload).catch(async e => { setErr(`Non salvato: ${e.message}`); await reload(); setMine({}) })
  }
  const all = v => save(Object.fromEntries(list.map(x => [x.symbol, v])))
  return (
    <Sheet title="Notifiche per titolo" sub={`Accese su ${n} di ${list.length} titoli seguiti`} onClose={onClose}>
      {!pushOn && <div className="warn">Le notifiche sono spente su questo dispositivo: accendile in Impostazioni, altrimenti qui non arriva niente.</div>}
      {err && <div className="warn bad" role="alert">{err}</div>}
      <div className="btns"><button className="btn ghost" disabled={n === list.length} onClick={() => all(true)}>Accendi tutte</button><button className="btn ghost" disabled={!n} onClick={() => all(false)}>Spegni tutte</button></div>
      <div className="liq-alertlist">{list.map(x => <label className="toggle" key={x.symbol}><span>{shortOf(x.symbol)}<div className="note">{on(x) ? how(x) : 'segnali solo registrati'}</div></span><input type="checkbox" checked={on(x)} onChange={() => save({ [x.symbol]: !on(x) })} /></label>)}</div>
      <p className="note">Vale per i segnali, su tutti i tuoi dispositivi. Le notifiche di ordini e posizioni aperte arrivano sempre. Voto e tipi di segnale si scelgono in «Notifiche di…», sotto i segnali di ogni titolo.</p>
    </Sheet>
  )
}
