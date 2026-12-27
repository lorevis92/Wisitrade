// Sezione Liquidità (solo Bitunix): l'app sorveglia range e livelli, avvisa a mossa fatta e suggerisce; decide Lorenzo.
// Regole in docs/liquidita.md. Separata da Apertura USA. Indirizzi: ?tab=sorveglia|storico|guida|regole, ?s=TITOLO (&sig=, &t=).
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { get, post, fmtPrice, fmtUsd, fmtSigned, ago } from '../lib/api.js'
import { load, save } from '../lib/store.js'
import { currentSubscription, enablePush, syncSubscription, pushSupported, isIOS, isStandalone } from '../lib/push.js'
import { useApp } from '../App.jsx'
import { KINDS, KIND_LIST, GRADES, ADVICE, rangeInfo, TF_MS } from '@shared/liquidity.js'
import LiqGuide from '../components/LiqGuide.jsx'
import { TradePanel, OpenTrades, SignalCard } from '../components/LiqTrade.jsx'
const LiqChart = lazy(() => import('../components/LiqChart.jsx'))

const TABS = [['sorveglia', 'Sorveglio'], ['storico', 'Storico'], ['guida', 'Guida'], ['regole', 'Regole']]
const short = s => s.replace(/USDT$/, '')
const num = s => { const v = parseFloat(String(s).replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : null }
const dur = t => ago(t).replace(' fa', '')

function Gate({ onOk }) {
  const [code, setCode] = useState(''), [err, setErr] = useState(null)
  const go = async e => { e.preventDefault(); setErr(null); save('adminCode', code.trim()); try { await get('/api/admin/check'); onOk() } catch (x) { save('adminCode', ''); setErr(x.message) } }
  return (
    <form className="card" onSubmit={go}>
      <div className="lab">Liquidità · area privata</div>
      <p className="body">L'app sorveglia range e livelli su Bitunix e ti avvisa quando la mossa è fatta. Serve lo stesso codice di controllo della Strategia.</p>
      <div className="field"><input type="password" value={code} onChange={e => setCode(e.target.value)} placeholder="Codice di controllo" aria-label="Codice di controllo" autoComplete="current-password" /></div>
      <button className="btn" style={{ marginTop: 10 }} disabled={!code.trim()}>Entra</button>
      {err && <div className="warn">{err}</div>}
    </form>
  )
}

// Avvisi su questo dispositivo: servono le notifiche attive e l'iscrizione alla sezione
function DeviceAlerts() {
  const { setPushOn } = useApp()
  const [on, setOn] = useState(() => load('liqDevice', false)), [busy, setBusy] = useState(false), [err, setErr] = useState(null)
  useEffect(() => { if (on) currentSubscription().then(async s => { if (!s) return setOn(false); await post('/api/liq/device', { endpoint: s.endpoint, on: true }) }).catch(() => setOn(false)) }, [])
  const toggle = async () => {
    setBusy(true); setErr(null)
    try {
      let s = await currentSubscription()
      if (!on && !s) { s = await enablePush(); setPushOn(true) } else if (!on) await syncSubscription(s)
      if (s) await post('/api/liq/device', { endpoint: s.endpoint, on: !on })
      save('liqDevice', !on); setOn(!on)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  if (!pushSupported() || (isIOS() && !isStandalone())) return <div className="note">{isIOS() ? 'Per gli avvisi su iPhone installa l\'app: Condividi, poi «Aggiungi alla schermata Home».' : 'Questo browser non supporta le notifiche.'}</div>
  return <><label className="toggle" style={{ borderTop: 0 }}><span>Avvisi su questo dispositivo<div className="note">Arrivano anche ad app chiusa, 24 ore su 24.</div></span><input type="checkbox" checked={on} disabled={busy} onChange={toggle} /></label>{err && <div className="warn">{err}</div>}</>
}

// Dove sta il prezzo tra i due bordi (o tra i livelli più vicini)
function Gauge({ lo, hi, price, range }) {
  const p = Math.max(-0.08, Math.min(1.08, (price - lo) / (hi - lo)))
  return <div className={`liq-gauge ${range ? 'range' : ''}`} role="img" aria-label={`prezzo al ${Math.round(p * 100)}% tra ${fmtPrice(lo)} e ${fmtPrice(hi)}`}><i style={{ left: `${10 + p * 80}%` }} /></div>
}
function lastText(l) {
  if (!l) return 'Nessun evento finora'
  return l.type === 'range' ? `Range riconosciuto ${ago(l.t)}` : `${KINDS[l.kind].label} ${l.side > 0 ? 'long' : 'short'}, voto ${l.grade}, ${ago(l.t)}`
}
function WatchRow({ x, onOpen }) {
  const r = x.ranges.at(-1), up = x.zones.filter(z => z.side > 0 && z.lo > x.price).sort((a, b) => a.lo - b.lo)[0], dn = x.zones.filter(z => z.side < 0 && z.hi < x.price).sort((a, b) => b.hi - a.hi)[0]
  const lo = r ? r.bot.lo : dn?.hi, hi = r ? r.top.hi : up?.lo, i = r && rangeInfo(r), pos = r && (x.price - lo) / (hi - lo)
  const where = r && (pos > 1 ? 'sopra il range' : pos < 0 ? 'sotto il range' : pos > 0.75 ? 'vicino al bordo alto' : pos < 0.25 ? 'vicino al bordo basso' : 'al centro: niente da fare')
  return (
    <button className="liq-row" onClick={() => onOpen(x.symbol)}>
      <span className="row"><b>{short(x.symbol)} <small className="muted">{x.watch.tf}</small></b><span className="mono">{fmtPrice(x.price)}</span></span>
      {x.err && !x.lastT ? <span className="note">{x.err}</span> : r
        ? <><span className="note">{r.manual ? 'Range tuo' : 'Range'} da {dur(r.from)}, alto {fmtUsd(i.pct)}%{i.narrow ? ', stretto rispetto ai costi' : ''} · {r.manual ? '' : `${r.up}+${r.dn} tocchi · `}{where}</span></>
        : <span className="note">{x.lastT ? 'Nessun range: seguo i livelli più vicini' : 'Primo controllo in corso'}</span>}
      {lo && hi && <><Gauge lo={lo} hi={hi} price={x.price} range={!!r} /><span className="row note mono"><span>{fmtPrice(lo)}{!r && dn ? ` ${dn.names[0]}` : ''}</span><span>{!r && up ? `${up.names[0]} ` : ''}{fmtPrice(hi)}</span></span></>}
      <span className="row note"><span className={x.pend.length ? 'liq-now' : ''}>{x.pend.length ? `In corso su ${x.pend[0].name}: aspetto la candela dopo` : lastText(x.last)}</span><span>{x.blocked ? 'solo avvisi' : x.watch.alerts ? '' : 'avvisi spenti'}</span></span>
    </button>
  )
}
function Finder({ pairs, onOpen }) {
  const [t, setT] = useState('')
  const q = t.trim().toUpperCase()
  const hits = q ? pairs.filter(([s, n]) => s.startsWith(q) || n.toUpperCase().includes(q)).sort((a, b) => a[0].length - b[0].length).slice(0, 8) : []
  return (
    <div className="card">
      <div className="field"><label className="lab" htmlFor="liq-find">Apri il grafico di un titolo</label><input id="liq-find" value={t} onChange={e => setT(e.target.value)} placeholder="BTC, NVDA, Tesla…" autoComplete="off" /></div>
      {q && <div className="chips" style={{ marginTop: 8 }}>{hits.map(([s, n, api]) => <button key={s} className="chip" onClick={() => onOpen(s)}>{short(s)}{n ? ` ${n}` : ''}{api ? '' : ' (solo avvisi)'}</button>)}{!hits.length && <span className="note">Nessun titolo su Bitunix con questo nome.</span>}</div>}
    </div>
  )
}

// ---------- Grafico di un titolo ----------
function SymbolView({ symbol, view, params, go, reload }) {
  const sigId = params.get('sig'), t0 = Number(params.get('t')) || null
  const [tf, setTf] = useState('5m'), [d, setD] = useState(null), [err, setErr] = useState(null), [g, setG] = useState(null)
  const [pick, setPick] = useState(null), [picked, setPicked] = useState(null), [draft, setDraft] = useState(null), [plan, setPlan] = useState(null), [busy, setBusy] = useState(false)
  const fetchIt = useCallback(() => get(`/api/liq/chart?symbol=${symbol}&tf=${tf}${sigId ? `&sig=${encodeURIComponent(sigId)}` : ''}`).then(x => { setD(x); setErr(null) }).catch(e => setErr(e.message)), [symbol, tf, sigId])
  useEffect(() => { fetchIt(); const id = setInterval(() => { if (!document.hidden) fetchIt() }, view?.slow ? 60000 : 20000); return () => clearInterval(id) }, [fetchIt, view?.slow])
  useEffect(() => { setG(null) }, [symbol, sigId])
  const focus = g || d?.focus || null
  const fresh = useMemo(() => { const s = d?.signals?.[0]; return s && Date.now() - s.at < 3600000 ? s : null }, [d])
  const w = d?.watch, manual = w?.manual || []
  const setWatch = async (patch, off = false) => { setBusy(true); try { await post('/api/liq/watch', { symbol, watch: off ? null : { tf, ...(w || {}), ...patch } }); await fetchIt(); reload() } catch (e) { setErr(e.message) } finally { setBusy(false) } }
  const onPick = p => {
    if (pick === 'stop' || pick === 'target') { setPicked({ what: pick, p, n: Date.now() }); setPick(null) }
    else if (pick === 'p') { setDraft(x => ({ ...x, p })); setPick(null) }
    else if (pick === 'top') { setDraft(x => ({ ...x, top: p })); setPick('bottom') }
    else if (pick === 'bottom') { setDraft(x => { const a = x.top ?? p; return { ...x, top: Math.max(a, p), bottom: Math.min(a, p) } }); setPick(null) }
  }
  const follow = async () => {
    const item = draft.type === 'level' ? { type: 'level', p: +draft.p } : { type: 'range', top: +draft.top, bottom: +draft.bottom, from: draft.from }
    await setWatch({ manual: [...manual.filter(m => m.id !== draft.id), item] }); setDraft(null); setPick(null)
  }
  const okDraft = draft && (draft.type === 'level' ? draft.p > 0 : draft.top > draft.bottom && draft.bottom > 0)
  const list = d ? [...d.signals, ...d.warm].sort((a, b) => b.t - a.t).slice(0, 6) : []
  const mine = view?.trades.open.filter(t => t.perp === symbol) || []
  const guide = k => go({ tab: 'guida', k })
  return (
    <>
      <div className="row liq-head"><button className="chip" onClick={() => go({})}>← Elenco</button><b>{short(symbol)}{d && d.name !== short(symbol) ? <small className="sec"> {d.name}</small> : null}</b><span className="mono">{fmtPrice(d?.price)}</span></div>
      <OpenTrades trades={mine} onDone={() => { reload(); fetchIt() }} onOpen={() => {}} />
      {err && <div className="warn">{err}</div>}
      <div className="row" style={{ marginBottom: 4 }}>
        <div className="seg small" style={{ width: 130 }}>{['5m', '15m'].map(x => <button key={x} className={(w?.tf || tf) === x ? 'on' : ''} disabled={busy} onClick={() => (w ? setWatch({ tf: x }) : setTf(x))}>{x.replace('m', ' min')}</button>)}</div>
        {w ? <button className="chip" disabled={busy} onClick={() => setWatch({}, true)}>Smetti di seguire</button> : <button className="btn small" style={{ width: 'auto', margin: 0 }} disabled={busy || !d} onClick={() => setWatch({})}>Segui {short(symbol)}</button>}
      </div>
      {d ? <Suspense fallback={<div className="chart-box" />}><LiqChart data={d} focus={focus} draft={draft} plan={plan} pick={pick} onPick={onPick} onSignal={setG} at={t0} /></Suspense> : !err && <div className="card empty">Carico le candele…</div>}
      {pick && <div className="warn" role="status">{{ top: 'Tocca il bordo alto', bottom: 'Ora tocca il bordo basso', p: 'Tocca il livello', stop: 'Tocca dove vuoi lo stop', target: 'Tocca dove vuoi il target' }[pick]}. <button className="liq-link" onClick={() => setPick(null)}>annulla</button></div>}
      {d && <>
        <div className="chips liq-tools">
          <button className="chip" onClick={() => { setDraft({ type: 'range' }); setPick('top') }}>Disegna un range</button>
          <button className="chip" onClick={() => { setDraft({ type: 'level' }); setPick('p') }}>Disegna un livello</button>
          {d.ranges.map(r => <button key={r.id} className="chip" onClick={() => { const m = manual.find(x => x.id === r.id); setDraft({ type: 'range', id: m?.id, from: r.from, top: m?.top ?? (r.top.lo + r.top.hi) / 2, bottom: m?.bottom ?? (r.bot.lo + r.bot.hi) / 2 }) }}>Correggi il range</button>)}
        </div>
        {draft && <div className="card">
          <div className="liq-fields">{(draft.type === 'level' ? [['p', 'Livello']] : [['top', 'Bordo alto'], ['bottom', 'Bordo basso']]).map(([k, n]) => <div className="field" key={k}><label className="lab" htmlFor={`d-${k}`}>{n}</label><input id={`d-${k}`} type="number" step="any" value={draft[k] ?? ''} onChange={e => setDraft({ ...draft, [k]: num(e.target.value) ?? undefined })} /><button className={`chip ${pick === k ? 'active' : ''}`} onClick={() => setPick(k)}>dal grafico</button></div>)}</div>
          <div className="row" style={{ marginTop: 10 }}><button className="btn ghost" onClick={() => { setDraft(null); setPick(null) }}>Annulla</button><button className="btn" disabled={!okDraft || busy} onClick={follow}>Segui</button></div>
          <div className="note">Da qui lo sorveglia l'app, con le stesse regole di quelli trovati da lei.</div>
        </div>}
        {manual.length > 0 && <div className="chips liq-tools">{manual.map(m => <button key={m.id} className="chip mine" disabled={busy} onClick={() => setWatch({ manual: manual.filter(x => x.id !== m.id) })} aria-label="Togli il disegno">{m.type === 'level' ? `Livello ${fmtPrice(m.p)}` : `Range ${fmtPrice(m.bottom)}–${fmtPrice(m.top)}`}{m.type === 'range' && !d.ranges.some(r => r.id === m.id) ? ' (finito)' : ''} ✕</button>)}</div>}
        {d.pend.map((p, i) => <div key={i} className="note liq-w">{p.type === 'dentro' ? `Sweep in corso su ${p.name}: aspetto la candela di conferma.` : `Il prezzo ha chiuso oltre ${p.name}: la candela dopo dice se è accettato.`} <button className="liq-link" onClick={() => guide(p.type === 'dentro' ? 'sweep' : 'breakout')}>cos'è?</button></div>)}
        {focus ? <SignalCard g={focus} minRR={view?.settings.minRR ?? 1.5} onGuide={guide} /> : <p className="note">{list.length ? 'Tocca un segnale per vedere cosa è successo e cosa suggerisce l\'app.' : 'Nessuna mossa fatta nelle candele mostrate. Le mosse compaiono qui dopo la candela di conferma.'}</p>}
        {view && <TradePanel symbol={symbol} tf={d.tf} sig={(g?.id && g) || (sigId && d.focus) || fresh} settings={view.settings} allowed={view.allowed} blocked={d.blocked} picked={picked} pick={pick} setPick={setPick} onPlan={setPlan} onDone={() => { reload(); fetchIt() }} />}
        {list.length > 0 && <div className="liq-list" style={{ margin: '0 0 12px' }}>{list.map(x => <div className="row" key={`${x.t}${x.kind}`}><button className="preset-main" onClick={() => setG(x)}><span className={x.side > 0 ? 'up' : 'down'}>{x.side > 0 ? '▲' : '▼'}</span> {KINDS[x.kind].label}, voto {x.grade} <span className="note">{ago(x.t + TF_MS[d.tf])}{x.warm ? ', prima che lo seguissi' : ''}{x.outcome ? `, ${x.outcome} ${fmtSigned(x.R, 1)}R` : ''}</span></button><button className="liq-link" onClick={() => guide(x.kind)}>cos'è?</button></div>)}</div>}
        {w && <AlertRules w={w} busy={busy} onSave={setWatch} />}
      </>}
    </>
  )
}
function AlertRules({ w, onSave, busy }) {
  const T = (k, t, n) => <label className="toggle" key={k}><span>{t}{n && <div className="note">{n}</div>}</span><input type="checkbox" checked={w[k]} disabled={busy || (k !== 'alerts' && !w.alerts)} onChange={() => onSave({ [k]: !w[k] })} /></label>
  return (
    <div className="card">
      <div className="lab">Avvisi per questo titolo</div>
      {T('alerts', 'Avvisami')}
      <div className="note" style={{ margin: '6px 0' }}>Comportamenti</div>
      <div className="chips">{KIND_LIST.map(k => <button key={k} className={`chip ${w.kinds.includes(k) ? 'active' : ''}`} aria-pressed={w.kinds.includes(k)} disabled={busy || !w.alerts} onClick={() => onSave({ kinds: w.kinds.includes(k) ? w.kinds.filter(x => x !== k) : [...w.kinds, k] })}>{KINDS[k].label}</button>)}</div>
      <div className="note" style={{ margin: '10px 0 6px' }}>Voto minimo</div>
      <div className="seg small">{GRADES.map(x => <button key={x} className={w.minGrade === x ? 'on' : ''} disabled={busy || !w.alerts} onClick={() => onSave({ minGrade: x })}>{x === 'A' ? 'solo A' : x === 'B' ? 'A e B' : 'tutti'}</button>)}</div>
      {T('onlyGood', 'Solo quelli convenienti', 'Niente avvisi con R:R netto sotto il minimo scelto nelle Regole.')}
      {T('range', 'Range riconosciuto')}{T('sweep', 'Sweep in corso, aspetto la conferma')}{T('cancel', 'Setup annullato')}
    </div>
  )
}

// ---------- Storico ----------
const agg = (rows, R) => { const c = rows.filter(x => R(x) !== null && R(x) !== undefined), s = c.reduce((a, x) => a + R(x), 0); return { n: rows.length, c: c.length, win: c.length ? c.filter(x => R(x) > 0).length / c.length * 100 : null, sum: c.length ? s : null, avg: c.length ? s / c.length : null } }
function Stats({ rows, R, head }) {
  const line = (name, list, k) => { const a = agg(list, R); return <tr key={k || name}><td>{name}</td><td className={a.avg > 0 ? 'up' : a.avg < 0 ? 'down' : ''}>{fmtSigned(a.avg)}</td><td className={a.sum > 0 ? 'up' : a.sum < 0 ? 'down' : ''}>{fmtSigned(a.sum, 1)}</td><td>{a.win === null ? '—' : `${Math.round(a.win)}%`}</td><td>{a.c}</td><td>{a.n}</td></tr> }
  return <div className="table-wrap"><table className="tbl"><thead><tr><th>{head}</th><th>R medio</th><th>R totale</th><th>In utile</th><th>Conclusi</th><th>Segnali</th></tr></thead><tbody>
    {KIND_LIST.filter(k => rows.some(x => x.kind === k)).map(k => line(KINDS[k].label, rows.filter(x => x.kind === k), k))}
    {GRADES.filter(k => rows.some(x => x.grade === k)).map(k => line(`Voto ${k}`, rows.filter(x => x.grade === k), k))}
    {line(<b>Totale</b>, rows, 'tot')}
  </tbody></table></div>
}
function History({ view, go }) {
  const [rows, setRows] = useState(null), [err, setErr] = useState(null), [kind, setKind] = useState(''), [n, setN] = useState(40)
  useEffect(() => { get('/api/liq/signals').then(x => setRows(x.signals)).catch(e => setErr(e.message)) }, [])
  const mine = (view?.trades.closed || []).map(t => ({ ...t, kind: t.sig?.kind || null, grade: t.sig?.grade || null })), list = (rows || []).filter(x => !kind || x.kind === kind)
  if (err) return <div className="warn">{err}</div>
  if (!rows) return <div className="card empty">Carico lo storico…</div>
  return (
    <>
      <h2 className="section-title">Segnali dell'app</h2>
      <p className="note">Risultato di ogni segnale anche se non sei entrato, in R al netto dei costi: 1R è la perdita allo stop. Se stop e target cadono nella stessa candela conta lo stop. Dopo 48 ore senza esito si chiude al prezzo di quel momento.</p>
      {rows.length ? <Stats rows={rows} R={x => x.R} head="Comportamento e voto" /> : <div className="card empty">Ancora nessun segnale. Arrivano mentre l'app sorveglia i titoli che segui.</div>}
      {rows.length > 0 && <>
        <div className="chips" style={{ margin: '12px 0 8px' }}>{['', ...KIND_LIST].map(k => <button key={k} className={`chip ${kind === k ? 'active' : ''}`} onClick={() => setKind(k)}>{k ? KINDS[k].label : 'Tutti'}</button>)}</div>
        <div className="liq-list">{list.slice(0, n).map(x => <button className="row preset-main" key={x.id} onClick={() => go({ s: x.symbol, sig: x.id })}><span><span className={x.side > 0 ? 'up' : 'down'}>{x.side > 0 ? '▲' : '▼'}</span> <b>{short(x.symbol)}</b> {KINDS[x.kind].label}, {x.grade}<div className="note">{new Date(x.at).toLocaleString('it-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {ADVICE[x.advice]}{x.good ? '' : ' · poco conveniente'}</div></span><span className={`mono ${x.R > 0 ? 'up' : x.R < 0 ? 'down' : 'muted'}`}>{x.outcome ? `${x.outcome} ${fmtSigned(x.R, 1)}R` : 'in corso'}</span></button>)}</div>
        {list.length > n && <button className="btn ghost" onClick={() => setN(n + 60)}>Mostra altri</button>}
      </>}
      <h2 className="section-title">Trade aperti da te</h2>
      {mine.length ? <>
        <Stats rows={mine} R={x => x.R} head="I tuoi trade" />
        <div className="liq-list" style={{ marginTop: 8 }}>{mine.map(t => <div className="row" key={t.id}><span><span className={t.side > 0 ? 'up' : 'down'}>{t.side > 0 ? '▲' : '▼'}</span> <b>{short(t.perp)}</b> {t.reason}<div className="note">{new Date(t.openedAt).toLocaleString('it-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {fmtPrice(t.entry)} → {fmtPrice(t.exit)}{t.sig ? ` · ${KINDS[t.sig.kind].label} ${t.sig.grade}` : ' · senza segnale'}{t.warnings?.includes('contro') ? ' · contro il suggerimento' : ''}{t.final ? '' : ' · provvisorio'}</div></span><span className={`mono ${t.pnl >= 0 ? 'up' : 'down'}`}>{fmtSigned(t.pnl)} USDT<div className="note">{fmtSigned(t.R, 1)}R</div></span></div>)}</div>
      </> : <div className="card empty">Nessun trade chiuso in questa sezione.</div>}
    </>
  )
}

// ---------- Regole ----------
const FIELDS = [['capital', 'Capitale della sezione', 'USDT', 'Su questa cifra si calcolano rischio e perdita del giorno.'], ['riskPct', 'Rischio per trade', '%', 'Perdita allo stop, costi compresi.'], ['dayLossPct', 'Perdita del giorno', '%', 'Raggiunta, serve una seconda conferma.'], ['pauseMin', 'Pausa dopo due stop di fila', 'min'], ['minRR', 'R:R netto minimo', '', 'Sotto, il segnale è «poco conveniente».'], ['leverage', 'Leva di partenza', 'x', 'La scegli comunque a ogni trade.']]
function Rules({ view, reload }) {
  const [f, setF] = useState(() => ({ ...view.settings })), [msg, setMsg] = useState(null)
  const put = async (patch = {}) => { const s = { ...f, ...patch }; setF(s); setMsg(null); try { const r = await post('/api/liq/settings', { settings: s }); setF(r.settings); setMsg('Salvato.'); reload() } catch (e) { setMsg(e.message) } }
  return (
    <div className="card">
      {FIELDS.map(([k, t, u, n]) => <label className="toggle" key={k}><span>{t}{n && <div className="note">{n}</div>}</span><span className="input-suffix liq-short"><input inputMode="decimal" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value.replace(',', '.') })} />{u && <span>{u}</span>}</span></label>)}
      <label className="toggle"><span>Blocca a perdita del giorno raggiunta<div className="note">Spento: avviso e seconda conferma. Acceso: fino a domani non si apre.</div></span><input type="checkbox" checked={f.dayBlock} onChange={() => put({ dayBlock: !f.dayBlock })} /></label>
      <button className="btn" onClick={() => put()}>Salva</button>{msg && <div className="note" role="status" style={{ marginTop: 8 }}>{msg}</div>}
      <p className="note">Rischi {fmtUsd(f.capital * f.riskPct / 100)} USDT a trade, {fmtUsd(f.capital * f.dayLossPct / 100)} USDT al giorno. Stop, margine isolato e controlli sull'exchange sono sempre attivi e non si spengono.</p>
    </div>
  )
}

export default function Liquidity() {
  const [params, setParams] = useSearchParams()
  const [authed, setAuthed] = useState(() => !!load('adminCode', '')), [view, setView] = useState(null), [err, setErr] = useState(null)
  const symbol = (params.get('s') || '').toUpperCase(), tab = symbol ? 'sorveglia' : TABS.some(x => x[0] === params.get('tab')) ? params.get('tab') : 'sorveglia'
  const go = p => { setParams(p); if (!p.k) window.scrollTo(0, 0) }
  const reload = useCallback(() => get('/api/liq/view').then(x => { setView(x); setErr(null) }).catch(e => { if (/codice/i.test(e.message)) setAuthed(false); else setErr(e.message) }), [])
  useEffect(() => { if (!authed) return; reload(); const id = setInterval(() => { if (!document.hidden) reload() }, view?.slow ? 60000 : 20000); return () => clearInterval(id) }, [authed, reload, view?.slow])
  if (!authed && tab !== 'guida') return <Gate onOk={() => setAuthed(true)} />
  const day = view?.trades.day
  return (
    <div className="liq">
      <div className="seg" role="tablist" style={{ marginBottom: 12 }}>{TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => go(k === 'sorveglia' ? {} : { tab: k })}>{t}</button>)}</div>
      {err && <div className="warn">{err}</div>}
      {tab === 'guida' && <LiqGuide open={params.get('k')} />}
      {tab !== 'guida' && !view && !err && <div className="card empty">Carico la sezione…</div>}
      {tab === 'storico' && view && <History view={view} go={go} />}
      {tab === 'regole' && view && <><Rules view={view} reload={reload} /><div className="card"><DeviceAlerts /></div></>}
      {tab === 'sorveglia' && view && (symbol ? <SymbolView key={symbol} symbol={symbol} view={view} params={params} go={go} reload={reload} /> : <>
        {(day.over || day.pauseUntil) && <div className="warn">{day.over ? `Limite di perdita del giorno raggiunto: ${fmtSigned(day.pnl)} USDT su ${fmtUsd(-day.limit)}.` : `Due stop di fila: pausa fino alle ${new Date(day.pauseUntil).toLocaleTimeString('it-CH', { hour: '2-digit', minute: '2-digit' })}. Rileggi il contesto.`}</div>}
        <OpenTrades trades={view.trades.open} onDone={reload} onOpen={s => go({ s })} />
        {view.list.length ? <div className="liq-watch">{view.list.map(x => <WatchRow key={x.symbol} x={x} onOpen={s => go({ s })} />)}</div> : <div className="card empty">Non segui ancora nessun titolo. Cercane uno e premi Segui sul grafico.</div>}
        <div className="note" style={{ margin: '6px 2px 12px' }}>{view.last ? `Ultimo controllo ${ago(view.last.at)}` : 'Primo controllo entro un minuto'} · {view.list.length} titoli su {view.max} · oggi {fmtSigned(day.pnl)} USDT in questa sezione</div>
        <Finder pairs={view.pairs} onOpen={s => go({ s })} />
        <div className="card"><DeviceAlerts /></div>
      </>)}
    </div>
  )
}
