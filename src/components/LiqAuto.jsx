// Automatico di Liquidità: Spento, Solo registra, Vero. «Vero» chiede sempre conferma con capitale, rischio, perdita massima del giorno
// e risultati registrati. Le decisioni si prendono sul server (server/liquidity-auto.js), anche ad app chiusa.
import { useState } from 'react'
import Sheet from './Sheet.jsx'
import { get, post, fmtUsd, fmtSigned, fmtPrice } from '../lib/api.js'
import { KINDS } from '@shared/liquidity.js'

const MODES = [['off', 'Spento'], ['record', 'Solo registra'], ['real', 'Vero']]
const SAY = {
  off: 'Non apre niente da solo. Le posizioni aperte restano gestite.',
  record: 'Nessun ordine: segna cosa avrebbe aperto e come sarebbe finita.',
  real: 'Ordini veri: apre da solo i segnali che passano le tue Regole, anche ad app chiusa.',
}
const day = t => new Date(t).toLocaleDateString('it-CH', { day: 'numeric', month: 'short' })
const Result = ({ s }) => (s.closed ? <span className={s.R > 0 ? 'up' : 'down'}>{fmtSigned(s.R, 1)}R su {s.closed} chiusi</span> : <span>{s.open ? `${s.open} aperti, nessuno chiuso` : 'ancora nessuno'}</span>)

export default function AutoCard({ view, reload }) {
  const mode = view.auto?.mode || 'off', open = view.trades.open
  const [info, setInfo] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(null), [ask, setAsk] = useState(false), [msg, setMsg] = useState(null)
  const go = async (path, body, end) => { if (busy) return; setBusy(true); setErr(null); setMsg(null); try { end?.(await post(path, body)) } catch (e) { setErr(e.message) } finally { setBusy(false); reload() } }
  const pick = m => { if (m === mode) return; if (m !== 'real') return go('/api/liq/auto', { mode: m }); setErr(null); setBusy(true); get('/api/liq/auto').then(setInfo).catch(e => setErr(e.message)).finally(() => setBusy(false)) }
  const closeAll = () => go('/api/liq/closeall', {}, r => { setAsk(false); if (r.failed.length) setErr(`Non chiuse: ${r.failed.join('; ')}. Chiudile su Bitunix.`); else setMsg(r.closed === 1 ? 'Chiusa 1 posizione.' : `Chiuse ${r.closed} posizioni.`) })
  return (
    <div className={`card liq-auto ${mode}`}>
      <div className="row"><h2>Automatico</h2><span className={`pill ${mode === 'real' ? 'gold' : ''}`}>{MODES.find(x => x[0] === mode)[1]}</span></div>
      <div className="seg" role="radiogroup" aria-label="Automatico">{MODES.map(([k, t]) => <button key={k} role="radio" aria-checked={mode === k} className={mode === k ? 'on' : ''} disabled={busy} onClick={() => pick(k)}>{t}</button>)}</div>
      {mode === 'real' ? <div className="warn">{SAY.real}</div> : <p className="note">{SAY[mode]}</p>}
      {err && !info && <div className="warn bad" role="alert">{err}</div>}{msg && <p className="note" role="status">{msg}</p>}
      {open.length > 0 && (ask
        ? <><div className="warn bad">Ordine vero: chiudo a mercato {open.length === 1 ? 'la posizione' : `le ${open.length} posizioni`} di questa sezione, anche quelle in mano a te. Apertura USA non si tocca.{mode === 'real' ? ' L\'automatico resta acceso e potrà aprirne altre.' : ''}</div>
          <div className="btns"><button className="btn ghost" disabled={busy} onClick={() => setAsk(false)}>No</button><button className="btn" disabled={busy} onClick={closeAll}>{busy ? 'Chiudo…' : 'Sì, chiudi tutto'}</button></div></>
        : <button className="btn ghost" style={{ marginTop: 10 }} disabled={busy} onClick={() => setAsk(true)}>Chiudi tutto</button>)}
      {info && <Confirm i={info} err={err} busy={busy} onClose={() => { setInfo(null); setErr(null) }} onOk={() => go('/api/liq/auto', { mode: 'real', confirm: true }, () => setInfo(null))} />}
    </div>
  )
}
function Confirm({ i, err, busy, onOk, onClose }) {
  const L = [['Capitale usato', i.capital === null ? 'saldo non leggibile' : `${fmtUsd(i.capital)} USDT`, i.capital !== null && i.capital < i.set ? `nelle Regole hai ${fmtUsd(i.set, 0)}, ma il saldo di Bitunix è ${fmtUsd(i.equity)}${i.reserve > 0 ? `, di cui ${fmtUsd(i.reserve)} dedicati ad Apertura USA` : ''}` : null],
    ['Rischio per trade', i.risk === null ? `${i.riskPct}%` : `${fmtUsd(i.risk)} USDT`, `${i.riskPct}% del capitale, costi compresi`], ['Perdita massima del giorno', `${fmtUsd(i.dayLoss)} USDT`, 'raggiunta, niente nuove entrate fino a domani'], ['Posizioni', i.max === 1 ? 'una alla volta' : `al massimo ${i.max} insieme`, `una per titolo, tra quelli che segui, leva ${i.leverage}x`]]
  return (
    <Sheet title="Accendere «Vero»?" onClose={() => (busy ? false : onClose())}>
      <p className="liq-real">Ordini veri su Bitunix, senza chiederti conferma</p>
      {L.map(([t, v, n]) => <div className="kv" key={t}><span className="sec">{t}{n && <div className="note">{n}</div>}</span><b className="mono">{v}</b></div>)}
      <div className="kv"><span className="sec">Registrati finora{i.sims.from && <div className="note">dal {day(i.sims.from)}, senza ordini</div>}</span><b className="mono"><Result s={i.sims} /></b></div>
      {i.real.n > 0 && <div className="kv"><span className="sec">Automatici veri finora</span><b className="mono"><Result s={i.real} /></b></div>}
      {!i.allowed && <div className="warn bad">Ordini veri spenti sul server: non si può accendere.</div>}
      {i.capital !== null && i.capital <= 0 && <div className="warn bad">Su Bitunix non c'è saldo per questa sezione: non aprirebbe niente.</div>}
      <p className="note">Una perdita può superare il rischio previsto in un movimento molto veloce. Puoi spegnerlo quando vuoi: ferma solo le nuove entrate.</p>
      {err && <div className="warn bad" role="alert">{err}</div>}
      <div className="btns"><button className="btn ghost" disabled={busy} onClick={onClose}>Annulla</button><button className="btn" disabled={busy || !i.allowed} onClick={onOk}>{busy ? 'Accendo…' : 'Accendi Vero'}</button></div>
    </Sheet>
  )
}
const when = t => new Date(t).toLocaleString('it-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
// Trade registrati e segnali non aperti, nello storico
export function AutoHistory({ a }) {
  const [n, setN] = useState(15), sims = a.sims
  return (
    <>
      <h2 className="section-title">Solo registrati</h2>
      {sims.length ? <><p className="note">Cosa avrebbe fatto l'automatico, senza ordini: <Result s={a.simStats} />{a.simStats.closed > 0 && `, ${fmtSigned(a.simStats.pnl)} USDT`}. Esito su candele da 1 minuto, nel dubbio il caso peggiore.</p>
        <div className="liq-list">{sims.slice(0, n).map(t => <div className="row" key={t.id + t.perp}><span><span className={t.side > 0 ? 'up' : 'down'}>{t.side > 0 ? '▲' : '▼'}</span> <b>{t.perp.replace(/USDT$/, '')}</b> {t.status === 'open' ? 'aperto' : t.reason}<div className="note">{when(t.openedAt)} · entrata {fmtPrice(t.entry)} · {KINDS[t.sig.kind].label} {t.sig.grade}{t.amb ? ' · dubbio' : ''}</div></span><span className={`mono ${t.R > 0 ? 'up' : t.R < 0 ? 'down' : ''}`}>{t.R === null ? '—' : `${fmtSigned(t.R, 1)}R`}</span></div>)}</div>
        {sims.length > n && <button className="btn ghost" onClick={() => setN(n + 40)}>Mostra altri</button>}</> : <div className="card empty">Nessun trade registrato. Scegli «Solo registra» nella scheda Reale.</div>}
      {a.skipped.length > 0 && <details className="fold"><summary>Segnali validi non aperti <small>{a.skipped.length}</small></summary><div className="liq-list">{a.skipped.map(x => <div className="row" key={x.id}><span><b>{x.perp.replace(/USDT$/, '')}</b> {KINDS[x.kind].label} {x.grade}<div className="note">{when(x.sigAt)} · {x.why}</div></span><span className="note">{x.mode === 'real' ? 'vero' : 'registra'}</span></div>)}</div></details>}
    </>
  )
}
