// Apertura e gestione delle posizioni della sezione Liquidità. I controlli veri sono sul server
// (server/liquidity-orders.js), che ricalcola tutto al momento della conferma.
import LiqMoves from './LiqMoves.jsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import Sheet, { Mini } from './Sheet.jsx'
import { useBackClose } from '../lib/backClose.js'
import { GuideCard } from './LiqGuide.jsx'
import { post, fmtPrice, fmtUsd, fmtSigned } from '../lib/api.js'
import { load, save } from '../lib/store.js'
import { useQuotes } from '../lib/quotes.js'
import { ADVICE, KINDS, PHASES, upnlOf } from '@shared/liquidity.js'

const pct = v => `${fmtUsd(v, 2)}%`
const name = s => s.replace(/USDT$/, '')
const num = s => { const v = parseFloat(String(s).replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : null }

export const ENDED = { stop: 'Stop toccato', target: 'Target toccato', scaduto: 'Scaduto dopo 48 ore' }
const sideName = s => (s > 0 ? 'Long' : 'Short')
const when = t => new Date(t).toLocaleString('it-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Calcolo e conferma di un ordine vero. phase: 'ordine' (scelte) → 'conferma' → eventuali 'avvisi' (seconda conferma del server)
function TradePanel({ symbol, tf, sig, settings, allowed, picked, setPick, phase, setPhase, setBusyUp, onPlan, onDone, onClose }) {
  const live = sig && !sig.outcome ? sig : null, want = live?.side || null // un segnale finito non suggerisce più il lato
  const [side, setSide] = useState(want)
  const [lev, setLev] = useState(() => String(load('liqLev', settings.leverage)))
  const [mg, setMg] = useState(''), [stop, setStop] = useState(''), [target, setTarget] = useState('')
  const [p, setP] = useState(null), [err, setErr] = useState(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null)
  const sending = useRef(false), seq = useRef(0), editing = useRef(false)
  editing.current = phase !== 'ordine'
  useEffect(() => { if (picked?.what === 'stop') setStop(String(picked.p)); if (picked?.what === 'target') setTarget(String(picked.p)) }, [picked])
  const body = { symbol, tf, side, leverage: num(lev) || settings.leverage, margin: num(mg), stop: num(stop), target: num(target), sigId: sig?.id || null }
  const key = JSON.stringify(body)
  useEffect(() => {
    if (!side) { setP(null); onPlan(null); return }
    let on = true
    const go = () => { if (editing.current) return; const n = ++seq.current; post('/api/liq/preview', body).then(x => { if (on && n === seq.current && !editing.current) { setP({ ...x, key }); setErr(null); onPlan({ entry: x.price, stop: x.stop, be: x.be, liq: x.liq, target: !x.rule || body.target ? x.target : null }) } }).catch(e => on && setErr(e.message)) }
    const a = setTimeout(go, 350), b = setInterval(go, 10000)
    return () => { on = false; clearTimeout(a); clearInterval(b) }
  }, [key])
  useEffect(() => () => onPlan(null), [])

  const send = async ack => {
    if (sending.current) return // un doppio tocco non invia due volte (e il server lo rifiuta comunque)
    sending.current = true; setBusy(true); setBusyUp(true); setErr(null)
    try {
      const r = await post('/api/liq/open', { ...body, seenPrice: p.price, ack })
      if (r.needConfirm) { setP({ ...r.preview, key }); setPhase('avvisi') }
      else { setPhase('ordine'); setSide(null); setMsg(`${sideName(r.trade.side)} aperto a ${fmtPrice(r.trade.entry)}. ${r.trade.rule ? `Stop ${fmtPrice(r.trade.stop)} attivo su Bitunix. Da qui l'app lo sposta da sola: prima al pareggio (${fmtPrice(r.trade.be)}), poi segue il prezzo.` : `Stop ${fmtPrice(r.trade.stop)} e target ${fmtPrice(r.trade.target)} attivi su Bitunix.`}`); onDone() }
    } catch (e) { setErr(e.message); setPhase('ordine'); onDone() } finally { sending.current = false; setBusy(false); setBusyUp(false) }
  }
  if (msg) return <><Mini><span><b className="up">Posizione aperta</b><small>{name(symbol)}</small></span><button className="btn" onClick={onClose}>Chiudi</button></Mini><p className="liq-done" role="status">{msg}</p><button className="btn" onClick={onClose}>Chiudi</button></>
  const L = side > 0 ? 'long' : 'short', no = p?.blocks || [], old = p?.key !== key // numeri di scelte precedenti: non si conferma finché non sono ricalcolati
  const nums = p && <dl className="liq-nums">
    <div className="hot"><dt>Perdi allo stop</dt><dd className="down">−{fmtUsd(p.loss)} USDT<small>{pct(p.lossPct)} del capitale</small></dd></div>
    <div className="hot"><dt>{p.rule ? 'Strada fino al target' : 'Guadagni al target'}</dt><dd className="up">{fmtSigned(p.gain)} USDT<small>R:R netto <span className={p.rr >= settings.minRR ? '' : 'down'}>{p.rr === null ? '—' : fmtUsd(p.rr)}</span></small></dd></div>
    <div><dt>Quantità</dt><dd>{p.qty}<small>{fmtUsd(p.notional, 0)} USDT</small></dd></div>
    <div><dt>Margine</dt><dd>{fmtUsd(p.margin)}<small>consigliato {fmtUsd(p.adviceMargin)}</small></dd></div>
    <div><dt>Liquidazione</dt><dd>{fmtPrice(p.liq)}<small>margine isolato</small></dd></div>
    <div><dt>Saldo libero</dt><dd>{fmtUsd(p.free)}<small>commissioni {fmtUsd(p.fees)}</small></dd></div>
  </dl>
  // pannello ridotto: lato, perdita allo stop e pulsante. Blocchi, avvisi e conferma si leggono sempre a pannello aperto
  const small = <Mini>{open => <><span><b className={side ? (side > 0 ? 'up' : 'down') : ''}>{side ? `${sideName(side)} ${name(symbol)}` : 'Scegli il lato'}</b><small>{side && p ? <>Ordine vero. Perdi <b className="down">{fmtUsd(p.loss)} USDT</b></> : 'Ordine vero'}</small></span>
    {phase !== 'ordine' ? <button className="btn" onClick={open}>Rileggi e conferma</button> : !side || !p || err || no.length ? <button className="btn" onClick={open}>{!side ? 'Scegli' : 'Leggi'}</button> : <button className={`btn liq-${L}`} disabled={busy || old} onClick={() => setPhase('conferma')}>{old ? 'Ricalcolo…' : `Rivedi ${L}`}</button>}</>}</Mini>
  const how = p?.rule && <p className="note">Uscita «Pareggio e segui»: lo stop va al pareggio netto (circa {fmtPrice(p.be)}) quando il prezzo lo supera dello {fmtUsd(p.rule.beMargin)}%, poi segue. Il target non chiude: da lì lo stop si stringe.</p>
  if (phase === 'conferma' && p) return (
    <>
      {small}
      <p className="liq-real">Ordine vero su Bitunix, a mercato</p>
      <div className="liq-recap"><b className={side > 0 ? 'up' : 'down'}>{sideName(side)} {name(symbol)}</b><span>{p.leverage}x · prezzo {fmtPrice(p.price)}</span></div>
      <div className="liq-prices"><span>Stop<b className="down">{fmtPrice(p.stop)}</b></span><span>Target<b className="up">{fmtPrice(p.target)}</b></span></div>
      {nums}{how}
      {p.warnings.map(w => <div className="warn" key={w.code}>{w.text}</div>)}
      <button className={`btn liq-${L}`} disabled={busy} onClick={() => send([])}>{busy ? 'Invio…' : `Conferma ${L}`}</button>
    </>
  )
  if (phase === 'avvisi' && p) return (
    <div role="alertdialog" aria-label="Seconda conferma">
      {small}
      <p className="liq-real">Prima di procedere con un ordine vero</p>
      {p.warnings.map(w => <div className="warn" key={w.code}>{w.text}</div>)}
      <p className="body">Numeri aggiornati: prezzo {fmtPrice(p.price)}, stop {fmtPrice(p.stop)}, target {fmtPrice(p.target)}, perdita allo stop <b className="down">{fmtUsd(p.loss)} USDT</b>, R:R netto {p.rr === null ? '—' : fmtUsd(p.rr)}. Decidi tu.</p>
      <div className="btns"><button className="btn ghost" disabled={busy} onClick={() => setPhase('ordine')}>Lascio stare</button><button className={`btn liq-${L}`} disabled={busy} onClick={() => send(p.warnings.map(w => w.code))}>{busy ? 'Invio…' : `Apri ${L} lo stesso`}</button></div>
    </div>
  )
  return (
    <>
      {small}
      <p className="liq-real">Ordine vero su Bitunix{p && side ? ` · ${name(symbol)} ${fmtPrice(p.price)}` : ''}</p>
      {!allowed && <div className="warn">Ordini veri spenti sul server: puoi fare i calcoli, non aprire.</div>}
      {sig?.outcome && <div className="note">Il segnale è finito ({ENDED[sig.outcome].toLowerCase()}): scegli tu il lato, stop e target si calcolano sul prezzo attuale.</div>}
      {live && p?.sigEnd && <div className="warn">Il segnale è appena finito ({ENDED[p.sigEnd].toLowerCase()}): stop e target ricalcolati sul prezzo attuale.</div>}
      <div className="liq-sides">
        {[1, -1].map(x => <button key={x} className={`${x > 0 ? 'long' : 'short'} ${side === x ? 'on' : ''}`} aria-pressed={side === x} disabled={busy} onClick={() => { setSide(side === x ? null : x); setStop(''); setTarget('') }}>{sideName(x)}{live?.side === x && !p?.sigEnd && <small>{['long', 'short'].includes(live.advice) ? 'suggerito' : 'lato del segnale'}</small>}</button>)}
      </div>
      {err && <div className="warn bad" role="alert">{err}</div>}
      {!side && <p className="note">Scegli il lato: l'app calcola stop, target e margine. Niente parte prima della conferma.</p>}
      {side && !p && !err && <div className="note">Calcolo stop, target e quantità…</div>}
      {side && p && <>
        <div className="liq-fields">
          <label className="field"><span className="lab">Leva{p.maxLev ? ` (max ${p.maxLev}x)` : ''}</span><input inputMode="numeric" value={lev} onChange={e => { setLev(e.target.value); if (num(e.target.value)) save('liqLev', num(e.target.value)) }} /></label>
          <label className="field"><span className="lab">Margine USDT</span><input inputMode="decimal" value={mg} placeholder={p.adviceMargin ? String(p.adviceMargin) : ''} onChange={e => setMg(e.target.value)} /></label>
          {[['stop', 'Stop', stop, setStop, p.stopWhy], ['target', 'Target', target, setTarget, p.targetWhy]].map(([k, t, v, set, why]) => (
            <div className="field" key={k}>
              <label className="lab" htmlFor={`liq-${k}`}>{t}</label>
              <input id={`liq-${k}`} inputMode="decimal" value={v} placeholder={String(p[k])} onChange={e => set(e.target.value)} />
              <div className="chips"><button className="chip" onClick={() => setPick(k)}>dal grafico</button>{v && <button className="chip" onClick={() => set('')}>automatico</button>}</div>
              <span className="note">{why}</span>
            </div>
          ))}
        </div>
        {nums}{how}
        {no.map(b => <div className="warn bad" key={b.code}>{b.text}</div>)}
        {!no.length && p.warnings.map(w => <div className="warn" key={w.code}>{w.text}</div>)}
        <button className={`btn liq-${L}`} disabled={busy || old || no.length > 0} onClick={() => setPhase('conferma')}>{old ? 'Ricalcolo…' : `Rivedi ${L}`}</button>
      </>}
    </>
  )
}

// Segnale a pannello ridotto: esito se è finito, altrimenti suggerimento e R:R
export function SignalMini({ g, children }) {
  const r = g.x?.n ?? g.R
  return <Mini><span>{g.outcome ? <><b className={r > 0 ? 'up' : 'down'}>{fmtSigned(r, 1)}R</b><small>segnale finito</small></> : <><b className={g.side > 0 ? 'up' : 'down'}>{ADVICE[g.advice]}</b><small>voto {g.grade}, R:R netto {fmtUsd(g.rr, 1)}</small></>}</span>{children}</Mini>
}

// Un segnale spiegato: esito se è finito, cosa è successo, suggerimento, prezzi e voto con i motivi
export function SignalInfo({ g, minRR, onGuide }) {
  const K = KINDS[g.kind], end = g.outcome, advised = ['long', 'short'].includes(g.advice)
  return (
    <>
      {end && <div className={`liq-end ${(g.x?.n ?? g.R) > 0 ? 'good' : 'bad'}`} role="status"><b>{g.x?.n != null ? 'Pareggio e segui' : ENDED[end]}</b><span>{fmtSigned(g.x?.n ?? g.R, 1)}R</span><small>{g.x?.n != null ? `Cashback a parte ${fmtSigned(g.cb)}R. Con la vecchia uscita: ${ENDED[end].toLowerCase()}, ${fmtSigned(g.R, 1)}R. ` : 'Vecchia uscita; «Pareggio e segui» è in calcolo. '}Segnale finito{g.endT ? ` ${when(g.endT)}` : ''}: non è più un suggerimento.</small></div>}
      <p className="body">Il prezzo {K.what}. È una mossa <b>{g.truth === 'falsa' ? 'falsa: è rientrata' : 'vera: è stata accettata'}</b>. {onGuide && <button className="liq-link" onClick={onGuide}>Cos'è?</button>}</p>
      <p className={`liq-advice ${end ? 'old' : advised ? (g.side > 0 ? 'long' : 'short') : 'wait'}`}><b>{end ? `Suggeriva: ${ADVICE[g.advice].toLowerCase()}` : ADVICE[g.advice]}.</b> {g.reason[0].toUpperCase() + g.reason.slice(1)}.</p>
      {!end && !g.good && <div className="warn">Poco conveniente: R:R netto {fmtUsd(g.rr, 1)}, sotto {minRR}.</div>}
      {g.note && <div className="warn">{g.note}</div>}
      <div className="liq-prices"><span>Entrata<b>{fmtPrice(g.entry)}</b></span><span>Stop<b className="down">{fmtPrice(g.stop)}</b></span><span>Target<b className="up">{fmtPrice(g.targets[0].p)}</b></span><span>R:R netto<b>{fmtUsd(g.rr, 1)}</b></span></div>
      <p className="note">Target: {g.targets.map(x => `${fmtPrice(x.p)} (${x.why})`).join(', poi ')}.{g.warm ? ' Visto prima che seguissi il titolo: non entra nello storico.' : ''}</p>
      <details className="fold"><summary>Perché voto {g.grade}</summary><ul className="liq-why">{g.why.map(x => <li key={x.txt}><b className={x.pts > 0 ? 'up' : x.pts < 0 ? 'down' : 'muted'}>{x.pts > 0 ? `+${x.pts}` : x.pts}</b> {x.txt}</li>)}</ul></details>
    </>
  )
}

// Pannello del segnale e dell'ordine. Una schermata alla volta: segnale → ordine → conferma (o segnale → guida); Indietro torna di uno.
export function LiqPanel({ symbol, tf, sig, start = 'segnale', settings, allowed, blocked, pick, setPick, picked, onPlan, onDone, onClose }) {
  const [phase, setPhase] = useState(start), busy = useRef(false)
  const deep = phase === 'conferma' || phase === 'avvisi'
  const back = useCallback(() => { if (busy.current) return false; setPhase(deep ? 'ordine' : 'segnale') }, [deep])
  const close = () => (busy.current ? false : onClose())
  const cancelPick = () => setPick(null)
  const g = sig, K = g && KINDS[g.kind]
  const title = phase === 'segnale' ? <>{K.label} <span className={`pill ${g.side > 0 ? 'long' : 'short'}`}>{sideName(g.side)}</span></> : phase === 'guida' ? 'Guida' : deep ? 'Conferma' : 'Apri una posizione'
  const sub = phase === 'segnale' ? `${name(symbol)} · voto ${g.grade} · ${g.outcome ? 'finito' : 'attivo'} · ${when(g.at || g.t)} · ${g.level.name}` : phase === 'guida' ? K.label : null
  return (
    <Sheet see step={phase} title={title} sub={sub} onClose={close} onBack={phase === start ? null : back}
      peek={pick ? <><span>Tocca il grafico dove vuoi {pick === 'stop' ? 'lo stop' : 'il target'}</span><button className="chip" onClick={cancelPick}>annulla</button></> : null}>
      <Layer on={phase !== start && !(start === 'ordine' && deep)} back={back} /><Layer on={deep} back={back} /><Layer on={!!pick} back={cancelPick} />
      {phase === 'segnale' && <>
        <SignalMini g={g}>{!blocked && <button className="btn" onClick={() => setPhase('ordine')}>Apri una posizione</button>}</SignalMini>
        <SignalInfo g={g} minRR={settings.minRR} onGuide={() => setPhase('guida')} />
        {blocked ? <p className="note">{blocked}. Su {name(symbol)} hai solo gli avvisi: per entrare usa l'app di Bitunix.</p> : <button className="btn" onClick={() => setPhase('ordine')}>Apri una posizione</button>}
      </>}
      {phase === 'guida' && <GuideCard k={g.kind} />}
      {(phase === 'ordine' || deep) && <TradePanel symbol={symbol} tf={tf} sig={g} settings={settings} allowed={allowed} picked={picked} setPick={setPick} phase={phase} setPhase={setPhase} setBusyUp={v => { busy.current = v }} onPlan={onPlan} onDone={onDone} onClose={onClose} />}
    </Sheet>
  )
}
function Layer({ on, back }) { useBackClose(on, back); return null }

// tutte le posizioni della sezione, prima quella del titolo aperto; toccando il nome si passa al suo grafico
export function OpenTrades({ trades, symbol, onTitle, follow, onDone }) {
  const q = useQuotes(trades.map(t => t.perp))
  if (!trades.length) return null
  const list = [...trades].sort((a, b) => (b.perp === symbol) - (a.perp === symbol))
  return <div className="card trades-open">{list.map(t => <OpenTrade key={t.id} t={t} px={q[t.perp]?.p} here={t.perp === symbol} onTitle={onTitle} fresh={follow ? follow.fresh : null} onDone={onDone} />)}</div>
}
// guadagno e prezzo si muovono con il flusso in tempo reale; lo stop e il resto arrivano dal server
function Pnl({ t, px }) {
  const u = (t.status === 'open' ? upnlOf(t, px) : null) ?? t.upnl
  return <span className={`mono live-num ${u >= 0 ? 'up' : 'down'}`}>{u === null ? '—' : `${fmtSigned(u)} USDT`}{u !== null && t.risk > 0 && <small className="sec"> {fmtSigned(u / t.risk, 1)}R</small>}</span>
}
function OpenTrade({ t, px, here, onTitle, fresh, onDone }) {
  const [edit, setEdit] = useState(false), [stop, setStop] = useState(''), [target, setTarget] = useState(''), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(null)
  const run = async (path, body) => { if (busy) return; setBusy(true); setErr(null); try { await post(path, { id: t.id, ...body }); setEdit(false); setAsk(false); setStop(''); setTarget('') } catch (e) { setErr(e.message) } finally { setBusy(false); onDone() } }
  return (
    <div className="pos">
      <div className="row">
        <span><span className={`pill ${t.side > 0 ? 'long' : 'short'}`}>{t.side > 0 ? 'Long' : 'Short'} {t.leverage}x</span> {here ? <b>{name(t.perp)}</b> : <button className="liq-link" onClick={() => onTitle(t.perp)}>{name(t.perp)}</button>}{t.auto && <small className="sec"> automatico</small>}</span>
        <Pnl t={t} px={px} />
      </div>
      {t.status !== 'open' ? <div className="warn bad">Ordine inviato, posizione non ancora riconosciuta: controlla su Bitunix.</div> : <>
        <div className="pos-grid"><span>Entrata<br /><b className="mono">{fmtPrice(t.entry)}</b></span><span>Prezzo<br /><b className="mono live-num">{fmtPrice(px ?? t.price)}</b></span><span>Stop<br /><b className="mono down">{fmtPrice(t.stop)}</b>{t.rise > 0 && !t.hand && <small className="liq-rise">{t.phase === 'attesa' ? 'al pareggio' : t.side > 0 ? 'sale' : 'scende'} da {fmtPrice(t.rise)}</small>}</span><span>Target<br /><b className="mono up">{fmtPrice(t.target)}</b></span></div>
        {t.rule && <>
          <div className={`liq-phase ${t.hand ? 'hand' : t.phase}`} role="status"><b>{t.hand ? 'In mano a te' : PHASES[t.phase]}</b><small>{t.hand ? (t.hand.by === 'bitunix' ? `Su Bitunix ${t.hand.why}. L'app non sposta più lo stop.` : 'L\'app non sposta più lo stop: decidi tu.') : t.phase === 'attesa' ? `Lo stop va al pareggio (${fmtPrice(t.be)}) quando il prezzo lo supera dello ${fmtUsd(t.rule.beMargin)}%.` : t.phase === 'pareggio' ? 'Da qui, costi compresi, non dovresti più perdere.' : 'Lo stop segue il prezzo migliore e non torna indietro.'}</small></div>
          <div className="kv"><span className="sec">Profitto bloccato</span><span className={`mono ${t.locked > 0 ? 'up' : ''}`}>{t.locked === null ? 'ancora niente' : `${fmtSigned(t.locked)} USDT`}</span></div>
          <div className="kv"><span className="sec">Cashback stimato, a parte</span><span className="mono">{fmtUsd(t.cashback)} USDT</span></div>
          {!t.hand && fresh === false && <div className="warn bad">Il controllo ogni secondo è fermo: intanto protegge lo stop su Bitunix. Lo sto facendo ripartire.</div>}
        </>}
        <LiqMoves t={t} />
        {t.slCheck?.state !== 'ok' && <div className="warn bad">Stop non verificato sull'ultimo controllo: guardalo su Bitunix.</div>}
        {edit && <div className="liq-fields">
          <label className="field"><span className="lab">Nuovo stop (solo più vicino)</span><input inputMode="decimal" value={stop} placeholder={String(t.stop)} onChange={e => setStop(e.target.value)} /></label>
          <label className="field"><span className="lab">Nuovo target</span><input inputMode="decimal" value={target} placeholder={String(t.target)} onChange={e => setTarget(e.target.value)} /></label>
        </div>}
        <div className="btns">
          {edit ? <><button className="btn ghost" disabled={busy} onClick={() => setEdit(false)}>Annulla</button><button className="btn" disabled={busy || (!num(stop) && !num(target))} onClick={() => run('/api/liq/move', { stop: num(stop), target: num(target) })}>Sposta</button></>
            : ask ? <><button className="btn ghost" disabled={busy} onClick={() => setAsk(false)}>No</button><button className="btn" disabled={busy} onClick={() => run('/api/liq/close')}>{busy ? 'Chiudo…' : 'Sì, chiudi a mercato'}</button></>
              : <><button className="btn ghost" onClick={() => setEdit(true)}>Stop e target</button><button className="btn ghost" onClick={() => setAsk(true)}>Chiudi subito</button></>}
        </div>
        {!edit && !ask && (t.rule && !t.hand ? <button className="btn ghost" style={{ marginTop: 8 }} disabled={busy} onClick={() => run('/api/liq/hand', { on: true })}>Prendi in mano</button>
          : <button className="btn ghost" style={{ marginTop: 8 }} disabled={busy} onClick={() => run('/api/liq/hand', { on: false })}>{t.hand ? 'Ridai all\'app' : 'Falla gestire all\'app'}</button>)}
      </>}
      {err && <div className="warn bad" role="alert">{err}</div>}
    </div>
  )
}
