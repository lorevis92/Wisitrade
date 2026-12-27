import { useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'

function Logo() {
  const [img, setImg] = useState(true)
  return (
    <Link to="/" className="logo">
      {img
        ? <img src="/logo-wisitrade.png" alt="Wisi Trade" onError={() => setImg(false)} />
        : <span>WISI<b>TRADE</b></span>}
    </Link>
  )
}

// Menu semplice sempre visibile: Strategia (la pagina iniziale), Liquidità e Impostazioni (con lo stato delle notifiche).
export function Navbar({ pushOn }) {
  const loc = useLocation()
  const onSettings = loc.pathname.startsWith('/impostazioni'), onLiq = loc.pathname.startsWith('/liquidita')
  return (
    <header className="nav">
      <div className="wrap">
        <div className="nav-top">
          <Logo />
          <nav className="nav-links" aria-label="Sezioni">
            <Link to="/" className={`nav-link ${onSettings || onLiq ? '' : 'active'}`}>Strategia</Link>
            <Link to="/liquidita" className={`nav-link ${onLiq ? 'active' : ''}`}>Liquidità</Link>
            <NavLink to="/impostazioni" className={`nav-link ${onSettings ? 'active' : ''}`} aria-label={`Impostazioni · notifiche ${pushOn ? 'attive' : 'spente'}`}>
              <span className="nav-gear" aria-hidden="true">⚙</span><span className="nav-label">Impostazioni</span> <span className={`dot ${pushOn ? '' : 'off'}`} />
            </NavLink>
          </nav>
        </div>
      </div>
    </header>
  )
}

export function Footer() {
  const [img, setImg] = useState(true)
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {img
              ? <img src="/logo-wisiverse.png" alt="WiSiVERSE" onError={() => setImg(false)} />
              : <span className="brand">WiSi<b>VERSE</b></span>}
            <span style={{ fontSize: 11, color: 'var(--text-sec)' }}>Part of the WiSiVERSE ecosystem</span>
          </div>
          <a href="https://wisiverse.com" target="_blank" rel="noreferrer">wisiverse.com →</a>
        </div>
        <p className="disclaimer">
          Wisi Trade esegue la strategia Apertura USA con regole automatiche. La sezione Liquidità sorveglia e avvisa: lì decidi e apri tu. Non è consulenza finanziaria. Il trading con leva può far perdere più del capitale investito. La modalità Reale apre e chiude ordini veri sui tuoi conti Bitunix e Bitget: usala con somme che puoi permetterti di perdere.
        </p>
      </div>
    </footer>
  )
}
