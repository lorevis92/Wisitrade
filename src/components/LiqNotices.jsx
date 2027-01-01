// «Notifiche di …» nella pagina di ogni titolo (Reale e Prova): quali segnali avvisano, con il conto degli ultimi 7 giorni per ogni scelta.
// I filtri fermano solo la notifica: il segnale si registra sempre e nell'elenco dice perché non ha avvisato (`nt`, scritto dal server).
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { get, post } from '../lib/api.js'
import { KINDS, KIND_LIST, GRADES, muteWhy } from '@shared/liquidity.js'
import { isShut, shortOf } from '@shared/titles.js'

const WHY = { off: () => 'titolo spento', chiusa: () => 'borsa USA chiusa', tipo: () => 'tipo escluso', voto: g => `voto ${g.grade}`, rr: () => 'poco conveniente', tardi: () => 'visto tardi', invio: () => 'nessun dispositivo raggiunto' }
export const mutedText = g => (g.nt?.length ? `senza notifica: ${g.nt.map(k => WHY[k]?.(g) || k).join(', ')}` : '')
const OUT = { chiusa: 'a borsa USA chiusa', tipo: 'di un tipo escluso', voto: 'con voto troppo basso', rr: 'poco convenienti' }

export default function LiqNotices({ symbol, watch, usa, auto, last, reload, onStop = null }) {
  const { pushOn } = useApp(), name = shortOf(symbol)
  const [rows, setRows] = useState(null), [mine, setMine] = useState({}), [err, setErr] = useState(null), [ask, setAsk] = useState(false)
  const line = useRef(Promise.resolve()), left = useRef(0), now = useRef({}) // un salvataggio alla volta, nell'ordine dei tocchi; now = scelte già aggiornate anche tra due tocchi ravvicinati
  useEffect(() => { let on = true; get(`/api/liq/notices?symbol=${symbol}`).then(x => on && setRows(x.rows)).catch(() => {}); return () => { on = false } }, [symbol, last])
  const w = { ...watch, ...mine }
  const save = patch => {
    now.current = { ...now.current, ...patch }; setErr(null); setMine(now.current); left.current++
    line.current = line.current.then(() => post('/api/liq/watch', { symbol, watch: patch })).then(reload, async e => { setErr(`Non salvato: ${e.message}`); await reload() }).finally(() => { if (!--left.current) { now.current = {}; setMine({}) } })
  }
  const got = (patch = {}) => (rows || []).filter(g => !muteWhy({ ...w, alerts: true, ...patch }, g, isShut(symbol, g.at)).length).length
  const out = {}
  for (const g of rows || []) { const k = muteWhy({ ...w, alerts: true }, g, isShut(symbol, g.at))[0]; if (k) out[k] = (out[k] || 0) + 1 }
  const n = got(), total = rows?.length || 0, off = !w.alerts, filtered = w.kinds.length < KIND_LIST.length || w.minGrade !== 'C' || w.onlyGood
  const num = x => (rows ? <small> {x}</small> : null)
  const T = (k, t, note, dis = off) => <label className="toggle" key={k}><span>{t}{note && <div className="note">{note}</div>}</span><input type="checkbox" checked={w[k]} disabled={dis} onChange={() => save({ [k]: !w[k] })} /></label>
  return (
    <section className="card liq-notices" aria-label={`Notifiche di ${name}`}>
      <label className="toggle"><h2>Notifiche di {name}</h2><input type="checkbox" checked={w.alerts} onChange={() => save({ alerts: !w.alerts })} aria-label={`Notifiche di ${name}`} /></label>
      {!pushOn && <div className="warn">Le notifiche sono spente su questo dispositivo: accendile in fondo alla pagina, altrimenti qui non arriva niente.</div>}
      {err && <div className="warn bad" role="alert">{err}</div>}
      <p className="body" role="status">{off ? 'Spente: i segnali si registrano soltanto.' : !rows ? 'Conto i segnali degli ultimi 7 giorni…' : !total ? 'Nessun segnale negli ultimi 7 giorni.' : <>Segnali degli ultimi 7 giorni che ti avrebbero avvisato con queste scelte: <b>{n} su {total}</b>.{n < total && ` Fuori: ${Object.entries(out).map(([k, v]) => `${v} ${OUT[k]}`).join(', ')}.`}</>}</p>
      <h3>Voto</h3>
      <div className="seg small">{[...GRADES].reverse().map(x => <button key={x} className={w.minGrade === x ? 'on' : ''} aria-pressed={w.minGrade === x} disabled={off} onClick={() => save({ minGrade: x })}>{{ A: 'Solo A', B: 'A e B', C: 'Tutti' }[x]}{num(got({ minGrade: x }))}</button>)}</div>
      <p className="note">Il voto C è il più debole: l'app non consiglia mai di entrare subito.</p>
      <h3>Tipo di segnale</h3>
      <div className="chips">{KIND_LIST.map(k => { const on = w.kinds.includes(k); return <button key={k} className={`chip ${on ? 'active' : ''}`} aria-pressed={on} disabled={off} onClick={() => { const l = now.current.kinds || watch.kinds; save({ kinds: l.includes(k) ? l.filter(x => x !== k) : [...l, k] }) }}>{KINDS[k].label}{num(got({ kinds: [k] }))}</button> })}</div>
      {T('onlyGood', 'Solo quelli convenienti', 'Esclude quelli con poca strada fino al target, secondo il minimo scelto in Regole.')}
      {usa && T('closed', 'Anche a borsa USA chiusa', `In quelle ore ci sono pochi scambi. Vale anche per l'automatico su «Vero»: se lo accendi, può aprire ${name} a borsa chiusa.${auto === 'real' ? ' Adesso è su «Vero».' : ''}`)}
      {filtered && <button className="btn ghost" disabled={off} onClick={() => save({ kinds: KIND_LIST, minGrade: 'C', onlyGood: false })}>Togli i filtri su voto e tipo</button>}
      <details className="fold"><summary>Altri avvisi <small>{['sweep', 'cancel', 'range'].filter(k => w[k]).length || 'nessuno'}</small></summary>
        {T('sweep', 'Sweep in corso', 'Prima della conferma: non è ancora un segnale.')}{T('cancel', 'Setup annullato', 'La mossa in corso non è stata confermata.')}{T('range', 'Range riconosciuto')}
      </details>
      <details className="fold"><summary>Perché un segnale non avvisa</summary>
        <ul className="list">
          <li>L'hai escluso qui sopra. Resta comunque nell'elenco, con scritto il motivo. Sui segnali di prima del 1° gennaio 2027 il motivo non c'è.</li>
          <li>Più segnali nello stesso minuto, anche di titoli diversi, arrivano in una notifica sola.</li>
          <li>La stessa mossa sullo stesso livello, entro un'ora, non fa un segnale nuovo. Questa è una regola del metodo e non si cambia da qui.</li>
        </ul>
      </details>
      {onStop && (ask ? <><p className="note">I segnali già registrati restano. Perdi scelte e disegni di {name}.</p><div className="btns"><button className="btn ghost" onClick={() => setAsk(false)}>No</button><button className="btn ghost" onClick={() => { setAsk(false); onStop() }}>Sì, smetti</button></div></> : <button className="btn ghost" onClick={() => setAsk(true)}>Smetti di seguire {name}</button>)}
    </section>
  )
}
