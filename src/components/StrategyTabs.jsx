// Le tre schede della strategia: Simulazione, Prova, Reale (la scheda scelta sta nell'indirizzo, ?mode=sim|paper|live).
const MODES = [['sim', 'Simulazione'], ['paper', 'Prova · capitale fittizio'], ['live', 'Reale']]

// liveLabel: nome della scheda Reale (la strategia opera su più exchange: l'exchange si sceglie sotto)
export default function StrategyTabs({ mode, setMode, style, liveLabel }) {
  return (
    <div className="seg" style={{ marginBottom: 12, ...style }}>
      {MODES.map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{k === 'live' && liveLabel ? liveLabel : l}</button>)}
    </div>
  )
}
