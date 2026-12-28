import { fmtPrice } from '../lib/api.js'
import { useLive, useLivePrice } from '../lib/live.js'
import { shortOf, volText } from '@shared/titles.js'

// Titolo e prezzo in alto, dal flusso in tempo reale; avvisa se è fermo o se la borsa USA è chiusa. x = { symbol, name, vol, shut, watch }
export default function Head({ x, price, onFollow, busy }) {
  const p = useLivePrice(x.symbol), s = useLive(), here = s.symbol === x.symbol
  return <>
    <div className="liq-head"><div><h1>{shortOf(x.symbol)}</h1><small>{x.name ? `${x.name}, ` : ''}5 minuti, {volText(x.vol)} al giorno</small></div>{onFollow && !x.watch && <button className="chip" disabled={busy} onClick={onFollow}>Segui</button>}<b className="price live-num">{fmtPrice(p ?? price)}</b></div>
    {here && s.stale && <div className="warn bad" role="alert">Prezzo fermo da {Math.max(20, Math.round(s.age / 1000))} secondi: non fidarti di quello che vedi. Mi sto ricollegando.</div>}
    {here && !s.stale && s.down && <div className="warn" role="status">Flusso in tempo reale interrotto: leggo il prezzo ogni pochi secondi e mi ricollego.</div>}
    {x.shut && <div className="warn">Borsa USA chiusa: pochi scambi su questo titolo. {x.watch ? (x.watch.closed && x.watch.alerts ? 'Ti avviso lo stesso, come hai scelto.' : 'I segnali si registrano, ma senza notifica.') : 'I movimenti contano meno.'}</div>}
  </>
}
