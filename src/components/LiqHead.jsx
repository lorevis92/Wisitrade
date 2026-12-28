import { fmtPrice } from '../lib/api.js'
import { useLive, useLivePrice } from '../lib/live.js'

// Prezzo in alto, dal flusso in tempo reale; avvisa se è fermo
export default function Head({ price }) {
  const p = useLivePrice(), s = useLive()
  return <>
    <div className="liq-head"><div><h1>BTC</h1><small>5 minuti, Bitunix</small></div><b className="price live-num">{fmtPrice(p ?? price)}</b></div>
    {s.stale && <div className="warn bad" role="alert">Prezzo fermo da {Math.max(20, Math.round(s.age / 1000))} secondi: non fidarti di quello che vedi. Mi sto ricollegando.</div>}
    {!s.stale && s.down && <div className="warn" role="status">Flusso in tempo reale interrotto: leggo il prezzo ogni pochi secondi e mi ricollego.</div>}
  </>
}
