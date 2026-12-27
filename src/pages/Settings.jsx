import { useState } from 'react'
import { useApp } from '../App.jsx'
import { enablePush, disablePush, testPush, pushSupported, isIOS, isStandalone, currentSubscription, syncSubscription } from '../lib/push.js'
import { load, save } from '../lib/store.js'

export default function Settings() {
  const { pushOn, setPushOn } = useApp()
  const [tradeAlerts, setTradeAlerts] = useState(() => load('tradeAlerts', false))
  const hasCode = !!load('adminCode', '')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const iosNeedsInstall = isIOS() && !isStandalone()

  const run = async fn => {
    setBusy(true); setMsg(null)
    try { await fn() } catch (e) { setMsg(e.message) } finally { setBusy(false) }
  }

  const togglePush = () => run(async () => {
    if (pushOn) { await disablePush(); setPushOn(false); setMsg('Notifiche disattivate.') }
    else { await enablePush(); setPushOn(true); setMsg('Notifiche attive su questo dispositivo.') }
  })

  const toggleTrade = () => run(async () => {
    const v = !tradeAlerts
    save('tradeAlerts', v); setTradeAlerts(v)
    const sub = await currentSubscription()
    if (!sub) { setMsg(v ? 'Attiva prima le notifiche: poi riceverai anche aperture e chiusure.' : null); return }
    const r = await syncSubscription(sub)
    if (v && !r?.tradeAlerts) { save('tradeAlerts', false); setTradeAlerts(false); throw new Error('Serve il codice di controllo: inseriscilo nella pagina Strategia.') }
    setMsg(v ? 'Riceverai una notifica a ogni apertura e chiusura della strategia.' : 'Avvisi delle operazioni spenti.')
  })

  return (
    <>
      <h1 className="page-title">Impostazioni</h1>
      <h2 className="section-title" style={{ marginTop: 0 }}>Notifiche</h2>
      <div className="card">
        {iosNeedsInstall && (
          <div className="warn" style={{ margin: '0 0 12px' }}>
            Su iPhone le notifiche funzionano solo dall'app installata: tocca Condividi → "Aggiungi alla schermata Home", poi apri Wisi Trade da lì e torna qui.
          </div>
        )}
        {!pushSupported() && !iosNeedsInstall && <div className="note" style={{ marginBottom: 10 }}>Questo browser non supporta le notifiche push.</div>}
        <button className={`btn ${pushOn ? 'ghost' : ''}`} disabled={busy || !pushSupported()} onClick={togglePush}>
          {pushOn ? 'Disattiva notifiche' : 'Attiva notifiche'}
        </button>
        {pushOn && (
          <button className="btn ghost" style={{ marginTop: 8 }} disabled={busy} onClick={() => run(async () => { const r = await testPush(); setMsg(r.ok ? 'Notifica di prova inviata.' : `Invio non riuscito (${r.status}).`) })}>
            Manda una notifica di prova
          </button>
        )}
        <label className="toggle" style={{ marginTop: 10 }}>
          <span>Aperture e chiusure della strategia<div className="note">{hasCode ? 'Una notifica per ogni operazione aperta o chiusa nel Reale.' : 'Disponibile dopo aver inserito il codice nella pagina Strategia.'}</div></span>
          <input type="checkbox" checked={tradeAlerts} disabled={busy || !hasCode} onChange={toggleTrade} />
        </label>
        {msg && <div className="note" style={{ marginTop: 8 }}>{msg}</div>}
      </div>

      <div className="note" style={{ margin: '0 2px 12px' }}>Qui scegli le notifiche della strategia (aperture, chiusure e avvisi del Reale). Gli avvisi della sezione Liquidità si scelgono lì, titolo per titolo. Le preferenze restano salvate solo in questo browser.</div>

      {hasCode && (
        <>
          <div className="lab section-title">Codice di controllo</div>
          <div className="card">
            <div className="note">Questo browser ha accesso alla pagina Strategia.</div>
            <button className="btn ghost" style={{ marginTop: 8 }} onClick={() => { save('adminCode', ''); save('tradeAlerts', false); location.reload() }}>Esci da questo browser</button>
          </div>
        </>
      )}
    </>
  )
}
