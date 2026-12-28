// Interruttore unico delle notifiche, con la prova e l'esito dell'ultimo invio. Uguale in Liquidità e in Impostazioni.
import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { ago } from '../lib/api.js'
import { load } from '../lib/store.js'
import { enablePush, disablePush, testPush, pushState, pushSupported, isIOS, isStandalone } from '../lib/push.js'

export default function PushPanel() {
  const { pushOn, setPushOn, pushErr, setPushErr } = useApp()
  const [st, setSt] = useState(null), [busy, setBusy] = useState(false), [wait, setWait] = useState(0)
  const read = useCallback(() => pushState().then(setSt).catch(() => {}), [])
  useEffect(() => { if (pushOn) read(); else setSt(null) }, [pushOn, read])
  // dopo una prova si aspetta la conferma del telefono
  useEffect(() => { if (!wait) return; const id = setInterval(read, 1500), end = setTimeout(() => setWait(0), 12000); return () => { clearInterval(id); clearTimeout(end) } }, [wait, read])
  const run = async fn => { setBusy(true); setPushErr(null); try { await fn() } catch (e) { setPushErr(e.message) } finally { setBusy(false) } }
  const toggle = () => run(async () => { if (pushOn) { await disablePush(); setPushOn(false) } else { await enablePush(); setPushOn(true); await read() } })
  const test = () => run(async () => { setSt(await testPush()); setWait(Date.now()) })

  if (isIOS() && !isStandalone()) return <div className="note">Per le notifiche su iPhone installa l'app: Condividi, poi «Aggiungi alla schermata Home».</div>
  if (!pushSupported()) return <div className="note">Questo browser non supporta le notifiche.</div>
  const l = st?.last, waiting = l?.ok && !l.ack && wait && Date.now() - l.at < 12000
  return (
    <>
      <label className="toggle" style={{ borderTop: 0 }}>
        <span>Notifiche su questo dispositivo<div className="note">{load('adminCode', '') ? 'Operazioni della strategia e Liquidità, anche ad app chiusa.' : 'Inserisci prima il codice di controllo in Strategia o in Liquidità.'}</div></span>
        <input type="checkbox" checked={pushOn} disabled={busy || (!pushOn && !load('adminCode', ''))} onChange={toggle} />
      </label>
      {pushErr && <div className="warn bad" role="alert">{pushErr}</div>}
      {pushOn && <>
        <div className="kv"><span className="sec">Dispositivo</span><span>{!st ? 'controllo…' : st.known && st.on ? 'iscritto' : 'non iscritto: riapri l\'app'}</span></div>
        <div className="kv"><span className="sec">Ultimo invio</span><span>{l ? `${l.title}, ${ago(l.at)}` : 'ancora nessuno'}</span></div>
        {l && <div className="kv"><span className="sec">Esito</span><span className={l.ok ? (l.ack ? 'up' : '') : 'down'}>{!l.ok ? 'fallito' : l.ack ? 'arrivata sul dispositivo' : waiting ? 'inviata, aspetto la conferma…' : 'inviata, nessuna conferma dal dispositivo'}</span></div>}
        {l && !l.ok && <div className="warn bad">{l.why}</div>}
        {l?.ok && !l.ack && !waiting && <div className="note">Il servizio notifiche l'ha accettata ma il dispositivo non ha confermato: se non la vedi, segui i passi per Samsung qui sotto.</div>}
        <button className="btn ghost" style={{ marginTop: 12 }} disabled={busy} onClick={test}>Prova notifica</button>
      </>}
      <details className="fold"><summary>Non arrivano su Samsung?</summary>
        <ul className="list">
          <li>Impostazioni → Batteria → Limiti di utilizzo in background → App mai in sospensione: aggiungi Wisi Trade e Chrome.</li>
          <li>Impostazioni → App → Wisi Trade → Batteria: scegli «Senza restrizioni». Fai lo stesso per Chrome.</li>
          <li>Impostazioni → App → Wisi Trade → Notifiche: accese, non «silenziose». Controlla anche Chrome.</li>
          <li>Impostazioni → App → Chrome → Dati mobili: consenti i dati in background.</li>
          <li>Controlla che «Non disturbare» e le Modalità non blocchino l'app.</li>
        </ul>
        <p className="note">I nomi possono cambiare un poco secondo la versione di One UI.</p>
      </details>
    </>
  )
}
