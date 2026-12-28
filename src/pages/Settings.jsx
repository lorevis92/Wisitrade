import PushPanel from '../components/PushPanel.jsx'
import { disablePush } from '../lib/push.js'
import { load, save } from '../lib/store.js'

export default function Settings() {
  const hasCode = !!load('adminCode', '')
  const leave = async () => { await disablePush().catch(() => {}); save('adminCode', ''); location.reload() } // senza codice, niente più avvisi qui
  return (
    <>
      <h1 className="page-title">Impostazioni</h1>
      <h2 className="section-title" style={{ marginTop: 0 }}>Notifiche</h2>
      <div className="card"><PushPanel /></div>
      <div className="note" style={{ margin: '0 2px 12px' }}>Un solo interruttore per tutto. Quali mosse avvisare lo scegli in Liquidità, titolo per titolo.</div>

      {hasCode && (
        <>
          <h2 className="section-title">Codice di controllo</h2>
          <div className="card">
            <div className="note">Questo browser ha accesso a Strategia e Liquidità. Uscendo si spengono anche le notifiche.</div>
            <button className="btn ghost" style={{ marginTop: 12 }} onClick={leave}>Esci da questo browser</button>
          </div>
        </>
      )}
    </>
  )
}
