import { Link, useLocation } from 'react-router-dom'
import Icon from './Icon.jsx'

// Il rosso dell'app sta solo qui, in WISI
const Logo = () => <Link to="/" className="logo" aria-label="Wisi Trade"><b>WISI</b> TRADE</Link>

// Menu sempre visibile: in basso sul telefono (sotto il pollice), in alto sul computer
export function Navbar({ pushOn }) {
  const { pathname: at, search } = useLocation(), prova = at.startsWith('/liquidita') && new URLSearchParams(search).get('tab') === 'prova', on = at.startsWith('/impostazioni') ? 2 : at.startsWith('/liquidita') ? 1 : 0
  const items = [['/', 'chart', 'Strategia'], ['/liquidita', 'drop', 'Liquidità'], ['/impostazioni', 'gear', 'Impostazioni']]
  return (
    <>
      <header className="nav"><div className="wrap nav-top"><Logo />{prova && <span className="pv-badge" role="note"><b>Prova</b> soldi finti</span>}</div></header>
      <Menu items={items} on={on} pushOn={pushOn} />
    </>
  )
}
function Menu({ items, on, pushOn }) {
  return (
    <nav className="nav-links" aria-label="Sezioni">
      {items.map(([to, icon, t], i) => (
        <Link key={to} to={to} className={`nav-link ${on === i ? 'active' : ''}`} aria-current={on === i ? 'page' : undefined} aria-label={i === 2 ? `Impostazioni · notifiche ${pushOn ? 'attive' : 'spente'}` : undefined}>
          <Icon name={icon} size={22} /><span>{t}</span>{i === 2 && <span className={`dot ${pushOn ? '' : 'off'}`} />}
        </Link>
      ))}
    </nav>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="row"><span><span className="brand">WiSi<b>VERSE</b></span> Part of the WiSiVERSE ecosystem</span><a href="https://wisiverse.com" target="_blank" rel="noreferrer">wisiverse.com</a></div>
        <p className="disclaimer">
          Wisi Trade esegue la strategia Apertura USA con regole automatiche. La sezione Liquidità sorveglia e avvisa: lì apri tu, oppure l'automatico se lo metti su «Vero». Non è consulenza finanziaria. Il trading con leva può far perdere più del capitale investito. La modalità Reale apre e chiude ordini veri sui tuoi conti Bitunix e Bitget: usala con somme che puoi permetterti di perdere.
        </p>
      </div>
    </footer>
  )
}
