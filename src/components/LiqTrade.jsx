// Apertura e gestione delle posizioni della sezione Liquidità. Decide sempre Lorenzo; i controlli veri sono sul server
// (server/liquidity-orders.js), che ricalcola tutto al momento della conferma.
import { useEffect, useRef, useState } from 'react'
import { post, fmtPrice, fmtUsd, fmtSigned } from '../lib/api.js'
import { load, save } from '../lib/store.js'
import { ADVICE, KINDS } from '@shared/liquidity.js'

const pct = v => `${fmtUsd(v, 2)}%`
const name = s => s.replace(/USDT$/, '')
const num = s => { const v = parseFloat(String(s).replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : null }

export function TradePanel({ symbol, tf, sig, settings, allowed, blocked, picked, setPick, pick, onPlan, onDone }) {
  const want = sig?.side || null
  const [side, setSide] = useState(want)
  const [lev, setLev] = useState(() => String(load('liqLev', settings.leverage)))
  const [mg, setMg] = useState(''), [stop, setStop] = useState(''), [target, setTarget] = useState('')
  const [p, setP] = useState(null), [err, setErr] = useState(null), [step, setStep] = useState(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null)
  const sending = useRef(false), seq = useRef(0), editing = useRef(null)
  editing.current = step
  useEffect(() => { setSide(want); setStop(''); setTarget(''); setStep(null) }, [sig?.id, sig?.t, symbol])
  useEffect(() => { if (picked?.what === 'stop') setStop(String(picked.p)); if (picked?.what === 'target') setTarget(String(picked.p)) }, [picked])
  const body = { symbol, tf, side, leverage: num(lev) || settings.leverage, margin: num(mg), stop: num(stop), target: num(target), sigId: sig?.id || null }
  const key = JSON.stringify(body)
  useEffect(() => {
    if (!side) { setP(null); onPlan(null); return }
    let on = true
    const go = () => { if (editing.current) return; const n = ++seq.current; post('/api/liq/preview', body).then(x => { if (on && n === seq.current && !editing.current) { setP(x); setErr(null); onPlan({ entry: x.price, stop: x.stop, target: x.target }) } }).catch(e => on && setErr(e.message)) }
    const a = setTimeout(go, 350), b = setInterval(go, 10000)
    return () => { on = false; clearTimeout(a); clearInterval(b) }
  }, [key])
  useEffect(() => () => onPlan(null), [])

  const send = async ack => {
    if (sending.current) return // un doppio tocco non invia due volte (e il server lo rifiuta comunque)
    sending.current = true; setBusy(true); setErr(null)
    try {
      const r = await post('/api/liq/open', { ...body, seenPrice: p.price, ack })
      if (r.needConfirm) { setP(r.preview); setStep('avvisi') }
      else { setStep(null); setSide(null); setMsg(`${r.trade.side > 0 ? 'Long' : 'Short'} aperto a ${fmtPrice(r.trade.entry)}. Stop ${fmtPrice(r.trade.stop)} e target ${fmtPrice(r.trade.target)} attivi su Bitunix.`); onDone() }
    } catch (e) { setErr(e.message); setStep(null); onDone() } finally { sending.current = false; setBusy(false) }
  }
  if (blocked) return <div className="card"><div className="lab">Apri una posizione</div><p className="body">{blocked}. Su {name(symbol)} hai solo gli avvisi: per entrare usa l'app di Bitunix.</p></div>
  const L = side > 0 ? 'long' : 'short', stopTrade = p?.blocks || []
  return (
    <div className="card liq-trade">
      <div className="row"><span className="lab">Apri una posizione vera</span>{p && side && <span className="note mono">{name(symbol)} {fmtPrice(p.price)}</span>}</div>
      {!allowed && <div className="warn">Ordini veri spenti sul server: puoi fare i calcoli, non aprire.</div>}
      <div className="liq-sides">
        {[1, -1].map(x => <button key={x} className={`${x > 0 ? 'long' : 'short'} ${side === x ? 'on' : ''}`} aria-pressed={side === x} disabled={busy} onClick={() => { setSide(side === x ? null : x); setStop(''); setTarget(''); setStep(null); setMsg(null) }}>{x > 0 ? 'Long' : 'Short'}{sig?.side === x && <small>{['long', 'short'].includes(sig.advice) ? 'suggerito' : 'lato del segnale'}</small>}</button>)}
      </div>
      {msg && <div className="note up" role="status">{msg}</div>}
      {err && <div className="warn" role="alert">{err}</div>}
      {side && !p && !err && <div className="note">Calcolo stop, target e quantità…</div>}
      {side && p && step !== 'avvisi' && <>
        <div className="liq-fields">
          <label className="field"><span className="lab">Leva{p.maxLev ? ` (max ${p.maxLev}x)` : ''}</span><input inputMode="numeric" value={lev} disabled={!!step} onChange={e => { setLev(e.target.value); if (num(e.target.value)) save('liqLev', num(e.target.value)) }} /></label>
          <label className="field"><span className="lab">Margine USDT</span><input inputMode="decimal" value={mg} disabled={!!step} placeholder={p.adviceMargin ? `consigliato ${p.adviceMargin}` : ''} onChange={e => setMg(e.target.value)} /></label>
          {[['stop', 'Stop', stop, setStop, p.stopWhy], ['target', 'Target', target, setTarget, p.targetWhy]].map(([k, t, v, set, why]) => (
            <div className="field" key={k}>
              <label className="lab" htmlFor={`liq-${k}`}>{t}</label>
              <input id={`liq-${k}`} inputMode="decimal" value={v} disabled={!!step} placeholder={String(p[k])} onChange={e => set(e.target.value)} />
              <div className="row"><button className={`chip ${pick === k ? 'active' : ''}`} disabled={!!step} onClick={() => setPick(pick === k ? null : k)}>{pick === k ? 'tocca il grafico' : 'dal grafico'}</button>{v && <button className="chip" disabled={!!step} onClick={() => set('')}>automatico</button>}</div>
              <span className="note">{why}</span>
            </div>
          ))}
        </div>
        <dl className="liq-nums">
          <div><dt>Perdi allo stop</dt><dd className="down">−{fmtUsd(p.loss)} USDT <small>{pct(p.lossPct)} del capitale</small></dd></div>
          <div><dt>Guadagni al target</dt><dd className="up">{fmtSigned(p.gain)} USDT</dd></div>
          <div><dt>R:R netto</dt><dd className={p.rr >= settings.minRR ? '' : 'down'}>{p.rr === null ? '—' : fmtUsd(p.rr)}</dd></div>
          <div><dt>Commissioni</dt><dd>{fmtUsd(p.fees)} USDT</dd></div>
          <div><dt>Quantità</dt><dd>{p.qty} <small>{fmtUsd(p.notional, 0)} USDT</small></dd></div>
          <div><dt>Margine</dt><dd>{fmtUsd(p.margin)} <small>consigliato {fmtUsd(p.adviceMargin)}</small></dd></div>
          <div><dt>Liquidazione</dt><dd>{fmtPrice(p.liq)}</dd></div>
          <div><dt>Saldo libero</dt><dd>{fmtUsd(p.free)}</dd></div>
        </dl>
        {stopTrade.map(b => <div className="warn" key={b.code}>{b.text}</div>)}
        {!stopTrade.length && p.warnings.map(w => <div className="note liq-w" key={w.code}>{w.text}</div>)}
        {!step ? <button className={`btn liq-${L}`} disabled={busy || stopTrade.length > 0} onClick={() => setStep('conferma')}>Rivedi {L}</button>
          : <div className="row"><button className="btn ghost" disabled={busy} onClick={() => setStep(null)}>Indietro</button><button className={`btn liq-${L}`} disabled={busy} onClick={() => send([])}>{busy ? 'Invio…' : `Conferma ${L}`}</button></div>}
      </>}
      {step === 'avvisi' && p && <div role="alertdialog" aria-label="Seconda conferma">
        <p className="body"><b>Prima di procedere</b></p>
        {p.warnings.map(w => <div className="warn" key={w.code}>{w.text}</div>)}
        <p className="note">Numeri aggiornati: prezzo {fmtPrice(p.price)}, stop {fmtPrice(p.stop)}, target {fmtPrice(p.target)}, perdita allo stop {fmtUsd(p.loss)} USDT, R:R netto {p.rr === null ? '—' : fmtUsd(p.rr)}. Decidi tu.</p>
        <div className="row"><button className="btn ghost" disabled={busy} onClick={() => setStep(null)}>Lascio stare</button><button className={`btn liq-${L}`} disabled={busy} onClick={() => send(p.warnings.map(w => w.code))}>{busy ? 'Invio…' : `Apri ${L} lo stesso`}</button></div>
      </div>}
    </div>
  )
}

export function OpenTrades({ trades, onDone, onOpen }) {
  if (!trades.length) return null
  return <div className="card">{trades.map(t => <OpenTrade key={t.id} t={t} onDone={onDone} onOpen={onOpen} />)}</div>
}
function OpenTrade({ t, onDone, onOpen }) {
  const [edit, setEdit] = useState(false), [stop, setStop] = useState(''), [target, setTarget] = useState(''), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(null)
  const run = async (path, body) => { if (busy) return; setBusy(true); setErr(null); try { await post(path, { id: t.id, ...body }); setEdit(false); setAsk(false); setStop(''); setTarget('') } catch (e) { setErr(e.message) } finally { setBusy(false); onDone() } }
  return (
    <div className="pos">
      <div className="row">
        <button className="preset-main" onClick={() => onOpen(t.perp)}><span className={`pill ${t.side > 0 ? 'long' : 'short'}`}>{t.side > 0 ? 'Long' : 'Short'} {t.leverage}x</span> <b>{name(t.perp)}</b></button>
        <span className={`mono ${t.upnl >= 0 ? 'up' : 'down'}`}>{t.upnl === null ? '—' : `${fmtSigned(t.upnl)} USDT`}{t.upnl !== null && t.risk > 0 && <small className="sec"> {fmtSigned(t.upnl / t.risk, 1)}R</small>}</span>
      </div>
      {t.status !== 'open' ? <div className="warn">Ordine inviato, posizione non ancora riconosciuta: controlla su Bitunix.</div> : <>
        <div className="pos-grid"><span>Entrata<br /><b className="mono">{fmtPrice(t.entry)}</b></span><span>Prezzo<br /><b className="mono">{fmtPrice(t.price)}</b></span><span>Stop<br /><b className="mono down">{fmtPrice(t.stop)}</b></span><span>Target<br /><b className="mono up">{fmtPrice(t.target)}</b></span></div>
        {t.slCheck?.state !== 'ok' && <div className="warn">Stop non verificato sull'ultimo controllo: guardalo su Bitunix.</div>}
        {edit && <div className="liq-fields">
          <label className="field"><span className="lab">Nuovo stop (solo più vicino)</span><input inputMode="decimal" value={stop} placeholder={String(t.stop)} onChange={e => setStop(e.target.value)} /></label>
          <label className="field"><span className="lab">Nuovo target</span><input inputMode="decimal" value={target} placeholder={String(t.target)} onChange={e => setTarget(e.target.value)} /></label>
        </div>}
        <div className="row" style={{ marginTop: 8 }}>
          {edit ? <><button className="btn ghost" disabled={busy} onClick={() => setEdit(false)}>Annulla</button><button className="btn" disabled={busy || (!num(stop) && !num(target))} onClick={() => run('/api/liq/move', { stop: num(stop), target: num(target) })}>Sposta</button></>
            : ask ? <><button className="btn ghost" disabled={busy} onClick={() => setAsk(false)}>No</button><button className="btn" disabled={busy} onClick={() => run('/api/liq/close')}>{busy ? 'Chiudo…' : 'Sì, chiudi a mercato'}</button></>
              : <><button className="btn ghost" onClick={() => setEdit(true)}>Stop e target</button><button className="btn" onClick={() => setAsk(true)}>Chiudi subito</button></>}
        </div>
      </>}
      {err && <div className="warn" role="alert">{err}</div>}
    </div>
  )
}

// Un segnale spiegato: cosa è successo, falsa o vera, suggerimento, prezzi e voto con i motivi
export function SignalCard({ g, minRR, onGuide }) {
  return (
    <div className={`card liq-sig ${g.side > 0 ? 'long' : 'short'}`}>
      <div className="row"><b>{KINDS[g.kind].label} · {g.side > 0 ? 'long' : 'short'}</b><span className="mono">voto {g.grade}</span></div>
      <div className="note">{new Date(g.at || g.t).toLocaleString('it-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {g.level.name} · <button className="liq-link" onClick={() => onGuide(g.kind)}>cos'è?</button></div>
      <p className="body">Il prezzo {KINDS[g.kind].what}. È una mossa <b>{g.truth === 'falsa' ? 'falsa: è rientrata' : 'vera: è stata accettata'}</b>.</p>
      <p className={`liq-advice ${['long', 'short'].includes(g.advice) ? '' : 'wait'}`}><b>{ADVICE[g.advice]}.</b> {g.reason[0].toUpperCase() + g.reason.slice(1)}.</p>
      {!g.good && <div className="warn">Poco conveniente: R:R netto {fmtUsd(g.rr, 1)}, sotto {minRR}.</div>}
      {g.note && <div className="warn">{g.note}</div>}
      <div className="pos-grid"><span>Entrata<br /><b className="mono">{fmtPrice(g.entry)}</b></span><span>Stop<br /><b className="mono down">{fmtPrice(g.stop)}</b></span><span>Target<br /><b className="mono up">{fmtPrice(g.targets[0].p)}</b></span><span>R:R netto<br /><b className="mono">{fmtUsd(g.rr, 1)}</b></span></div>
      <div className="note">Target: {g.targets.map(x => `${fmtPrice(x.p)} (${x.why})`).join(', poi ')}.{g.outcome ? ` Esito: ${g.outcome}, ${fmtSigned(g.R, 1)}R.` : ''}</div>
      <details><summary className="note liq-link">Perché voto {g.grade}</summary><ul className="list">{g.why.map(x => <li key={x.txt}><span className="mono">{x.pts > 0 ? `+${x.pts}` : x.pts}</span> {x.txt}</li>)}</ul></details>
    </div>
  )
}
