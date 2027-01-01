// Sezione Liquidità (tutti i titoli di Bitunix, a 5 minuti): l'app sorveglia range e livelli, avvisa a mossa fatta e suggerisce.
// Si apre sul grafico dell'ultimo titolo guardato, con sotto stato, posizione aperta e segnali.
// Regole in docs/liquidita.md. Separata da Apertura USA. Indirizzi: ?tab=prova|storico|guida|regole; ?s= titolo, ?sig= apre un segnale, ?t= un momento del grafico.
import { lineTags } from '../lib/tags.js'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, Fragment } from 'react'
import { useSearchParams } from 'react-router-dom'
import { get, post, fmtPrice, fmtUsd, fmtSigned, ago } from '../lib/api.js'
import { load, save } from '../lib/store.js'
import PushPanel from '../components/PushPanel.jsx'
import AutoCard, { AutoHistory } from '../components/LiqAuto.jsx'
import Table from '../components/Table.jsx'
import { feed, useLive } from '../lib/live.js'
import { useStopDue } from '../lib/quotes.js'
import { KINDS, KIND_LIST, GRADES, LIQ_PERP, rangeInfo, exitOf } from '@shared/liquidity.js'
import { GROUPS, groupOf, shortOf as short } from '@shared/titles.js'
import { TitleBar, TitleSearch, TitleFilter } from '../components/LiqTitles.jsx'
import AlertsSheet, { AlertsLine } from '../components/LiqAlerts.jsx'
import LiqGuide from '../components/LiqGuide.jsx'
import { LiqPanel, OpenTrades, ENDED } from '../components/LiqTrade.jsx'
import LiqMoves from '../components/LiqMoves.jsx'
import Sheet from '../components/Sheet.jsx'
import Head from '../components/LiqHead.jsx'
const LiqProva = lazy(() => import('../components/LiqProva.jsx'))
const LiqChart = lazy(() => import('../components/LiqChart.jsx'))

const keyOf = g => g && (g.id || `${g.t}|${g.kind}|${g.side}`) // come sigKey di LiqChart, che si scarica dopo
const TABS = [['sorveglia', 'Reale'], ['prova', 'Prova'], ['storico', 'Storico'], ['guida', 'Guida'], ['regole', 'Regole']]
const EXIT_NAME = { stop: 'Stop', pareggio: 'Pareggio', segue: 'Seguito', scaduto: 'Scaduto' }
const MODE = { off: 'Spento', record: 'Solo registra', real: 'Vero' }
const num = s => { const v = parseFloat(String(s).replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : null }
const dur = t => ago(t).replace(' fa', '')

function Gate({ onOk }) {
  const [code, setCode] = useState(''), [err, setErr] = useState(null)
  const go = async e => { e.preventDefault(); setErr(null); save('adminCode', code.trim()); try { await get('/api/admin/check'); onOk() } catch (x) { save('adminCode', ''); setErr(x.message) } }
  return (
    <form className="card" onSubmit={go}>
      <h1 className="page-title">Liquidità</h1>
      <p className="body">L'app sorveglia range e livelli su Bitunix e ti avvisa quando la mossa è fatta. Serve lo stesso codice di controllo della Strategia.</p>
      <div className="field"><input type="password" value={code} onChange={e => setCode(e.target.value)} placeholder="Codice di controllo" aria-label="Codice di controllo" autoComplete="current-password" /></div>
      <button className="btn" style={{ marginTop: 10 }} disabled={!code.trim()}>Entra</button>
      {err && <div className="warn">{err}</div>}
    </form>
  )
}

// Dove sta il prezzo tra i due bordi (o tra i livelli più vicini)
function Gauge({ lo, hi, price, range }) {
  const p = Math.max(-0.08, Math.min(1.08, (price - lo) / (hi - lo)))
  return <div className={`liq-gauge ${range ? 'range' : ''}`} role="img" aria-label={`prezzo al ${Math.round(p * 100)}% tra ${fmtPrice(lo)} e ${fmtPrice(hi)}`}><i style={{ left: `${10 + p * 80}%` }} /></div>
}
function lastText(l) {
  if (!l) return 'Nessun evento finora'
  return l.type === 'range' ? `Range riconosciuto ${ago(l.t)}` : `${KINDS[l.kind].label} ${l.side > 0 ? 'long' : 'short'}, voto ${l.grade}, ${l.done ? 'finito' : ago(l.t)}`
}
// Situazione di adesso: range, livelli vicini, tentativi in corso, automatico, ultimo controllo
function State({ x, d, view, levels }) {
  const live = useLive(), price = (live.symbol === d.symbol ? live.price : null) ?? d.price, r = d.ranges.at(-1), i = r && rangeInfo(r), lo = r ? r.bot.lo : levels[1]?.lo, hi = r ? r.top.hi : levels[0]?.hi, pos = (price - lo) / (hi - lo)
  const where = r && (pos > 1 ? 'sopra il range' : pos < 0 ? 'sotto il range' : pos > 0.75 ? 'vicino al bordo alto' : pos < 0.25 ? 'vicino al bordo basso' : 'al centro: niente da fare')
  return (
    <div className="card liq-state">
      <p>{r ? <><b>{r.manual ? 'Range tuo' : 'Range'} da {dur(r.from)}</b>, alto {fmtUsd(i.pct)}%{i.narrow ? ', stretto rispetto ai costi' : ''}{r.manual ? '' : `, ${r.up}+${r.dn} tocchi`}. Prezzo {where}.</> : <><b>Nessun range.</b> Seguo i livelli più vicini.</>}</p>
      {lo > 0 && hi > lo && <Gauge lo={lo} hi={hi} price={price} range={!!r} />}
      <div className="liq-near">{[['Livello sopra', levels[0], 'hi'], ['Livello sotto', levels[1], 'lo']].map(([t, z, k]) => <div key={t}><span>{t}</span><b>{z ? fmtPrice(z[k]) : '—'}</b><small>{z ? z.names[0] : 'nessuno vicino'}</small></div>)}</div>
      {d.pend.map((p, n) => <div key={n} className="note liq-w">{p.type === 'dentro' ? `Sweep in corso su ${p.name}: aspetto la candela di conferma.` : `Il prezzo ha chiuso oltre ${p.name}: la candela dopo dice se è accettato.`}</div>)}
      {x.err && <div className="warn">{x.err}</div>}
      <p className="note">{lastText(x.last)} · automatico: {MODE[view.auto?.mode] || 'Spento'} · {view.last ? `controllo ${ago(view.last.at)}` : 'primo controllo entro un minuto'} · oggi {fmtSigned(view.trades.day.pnl)} USDT</p>
    </div>
  )
}

// ---------- Un titolo ----------
function SignalRow({ x, onOpen, title = false }) {
  return (
    <button className="liq-sigrow" onClick={() => onOpen(x)}>
      <i className={`${x.side > 0 ? 'long' : 'short'} ${x.outcome ? 'dim' : ''}`} aria-hidden="true" />
      <span><b>{title && `${short(x.symbol)}, `}{title ? KINDS[x.kind].label.toLowerCase() : KINDS[x.kind].label}</b><small>{x.side > 0 ? 'Long' : 'Short'}, voto {x.grade} · {ago(x.at || x.t)}{x.warm ? ' · visto alla partenza' : ''}</small></span>
      {x.outcome && x.x && x.x.n !== null ? <em className={x.x.n > 0.02 ? 'up' : x.x.n < -0.05 ? 'down' : ''}>{EXIT_NAME[x.x.how] || 'uscito'} {fmtSigned(x.x.n, 1)}R<small>cashback {fmtSigned(x.cb, 2)}R{x.x.amb ? ' · dubbio' : ''}</small><small>vecchia uscita {fmtSigned(x.R, 1)}R</small></em>
        : x.outcome ? <em className="muted">{x.x ? 'sto seguendo' : 'in calcolo'}<small>vecchia uscita: {ENDED[x.outcome].split(' ')[0].toLowerCase()} {fmtSigned(x.R, 1)}R</small></em> : <em className="live">attivo</em>}
    </button>
  )
}
function Title({ view, symbol, params, reload, onTitle }) {
  const sigId = params.get('sig'), t0 = Number(params.get('t')) || null
  const [d, setD] = useState(null), [err, setErr] = useState(null)
  const [panel, setPanel] = useState(null) // { sig, start }: pannello del segnale o dell'ordine
  const [pick, setPick] = useState(null), [picked, setPicked] = useState(null), [draft, setDraft] = useState(null), [plan, setPlan] = useState(null), [busy, setBusy] = useState(false)
  const stage = useRef(null), shown = useRef(null)
  const fetchIt = useCallback(() => get(`/api/liq/chart?symbol=${symbol}${sigId ? `&sig=${encodeURIComponent(sigId)}` : ''}`).then(x => { setD(x); setErr(null) }).catch(e => setErr(e.message)), [sigId, symbol])
  useEffect(() => { fetchIt(); const id = setInterval(() => { if (!document.hidden) fetchIt() }, view?.slow ? 60000 : 20000); return () => clearInterval(id) }, [fetchIt, view?.slow])
  // candela nuova o pagina di nuovo visibile: si rileggono subito candele chiuse, segnali e posizioni
  useEffect(() => {
    let t = feed.snapshot().bar?.t || 0, id = 0
    const off = feed.subscribe(s => { if (s.bar?.t > t) { if (t) { clearTimeout(id); id = setTimeout(fetchIt, 4000) } t = s.bar.t } })
    const see = () => { if (!document.hidden) { fetchIt(); reload() } }
    document.addEventListener('visibilitychange', see)
    return () => { off(); clearTimeout(id); document.removeEventListener('visibilitychange', see) }
  }, [fetchIt, reload])
  const all = useMemo(() => (d ? [...d.signals, ...d.warm, ...(d.focus ? [d.focus] : [])] : []), [d])
  const sig = useMemo(() => (panel?.sig ? all.find(x => keyOf(x) === keyOf(panel.sig)) || panel.sig : null), [panel, all]) // sempre l'ultima situazione del segnale
  const open = useCallback((s, start = 'segnale') => { setPanel({ sig: s, start, n: Date.now() }); setDraft(null); setPicked(null)}, [])
  const close = useCallback(() => { setPanel(null); setPick(null); setPlan(null) }, [])
  // arrivo da una notifica o dallo storico: si apre subito il pannello di quel segnale
  useEffect(() => { if (sigId && d?.focus && shown.current !== sigId) { shown.current = sigId; open(d.focus) } }, [sigId, d, open])
  const levels = useMemo(() => {
    if (!d) return []
    const z = d.zones.filter(x => !x.range)
    return [z.filter(x => x.side > 0 && x.hi > d.price).sort((a, b) => a.hi - b.hi)[0], z.filter(x => x.side < 0 && x.lo < d.price).sort((a, b) => b.lo - a.lo)[0]]
  }, [d])
  // linee con nome e prezzo: ordine in preparazione, segnale guardato o posizione aperta. Il target è un riferimento se non chiude la posizione
  const trade = view.trades.open.find(t => t.perp === symbol && t.status === 'open') || null
  const tags = useMemo(() => {
    const t = trade, own = t && (!t.rule || (t.hand && t.moves?.some(m => m.from?.target !== m.to?.target)))
    return lineTags({ sig, order: plan, draft, px: d?.price, pos: t && { side: t.side, entry: t.entry, stop: t.stop, be: t.be, rise: t.hand ? null : t.rise, liq: t.liq, target: own || t.sigId ? t.target : null, ref: !own } })
  }, [sig, plan, draft, trade, d?.price])
  const list = useMemo(() => [...(d?.signals || []), ...(d?.warm || [])].sort((a, b) => b.t - a.t), [d]), act = list.filter(x => !x.outcome), past = list.filter(x => x.outcome).slice(0, 20)
  const fresh = act.find(x => x.id && Date.now() - x.at < 3600000) || null
  const w = d?.watch, manual = w?.manual || []
  const setWatch = async patch => { setBusy(true); try { await post('/api/liq/watch', { symbol, watch: patch }); await fetchIt(); reload() } catch (e) { setErr(e.message) } finally { setBusy(false) } }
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
  const x = view.list.find(i => i.symbol === symbol) || { symbol, name: d?.name, vol: d?.vol, shut: d?.shut, price: d?.price, last: null }, mine = view.trades.open.filter(t => t.perp === symbol), day = view.trades.day, drawPick = pick && !panel
  const draw = (x, what) => { setDraft(x); setPick(what); stage.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }
  return (
    <>
      <Head x={x} price={d?.price ?? x.price} busy={busy} onFollow={() => setWatch({})} />
      {(day.over || day.pauseUntil) && <div className="warn bad">{day.over ? `Limite di perdita del giorno raggiunto: ${fmtSigned(day.pnl)} USDT su ${fmtUsd(-day.limit)}.` : `Due perdite di fila: pausa fino alle ${new Date(day.pauseUntil).toLocaleTimeString('it-CH', { hour: '2-digit', minute: '2-digit' })}. Rileggi il contesto.`}</div>}
      {err && <div className="warn bad">{err}</div>}
      <div ref={stage} className="liq-stage">
        {drawPick && <div className="liq-picking" role="status"><span>{{ top: 'Tocca il bordo alto', bottom: 'Ora tocca il bordo basso', p: 'Tocca il livello' }[pick]}</span><button className="chip" onClick={() => setPick(null)}>annulla</button></div>}
        <Suspense fallback={<div className="chart"><div className="chart-tools" /><div className="chart-area" /></div>}><LiqChart data={d} sel={sig} tags={tags} fitKey={panel ? `p${panel.n}${plan ? 'o' : ''}` : trade ? `t${trade.id}` : ''} pick={pick} onPick={onPick} onSignal={open} at={t0} levels={levels} lifted={!!panel} /></Suspense>
      </div>
      {!d && <OpenTrades trades={view.trades.open} symbol={symbol} onTitle={onTitle} follow={view.follow} onDone={reload} />}
      {d && <>
        <State x={x} d={d} view={view} levels={levels} />
        <OpenTrades trades={view.trades.open} symbol={symbol} onTitle={onTitle} follow={view.follow} onDone={() => { reload(); fetchIt() }} />
        {d.blocked ? <p className="note">{d.blocked}. Hai solo gli avvisi: per entrare usa l'app di Bitunix.</p> : <button className="btn liq-openbtn" onClick={() => open(fresh, 'ordine')}>Apri una posizione</button>}
        <h2 className="section-title">Segnali attivi</h2>
        {act.length ? <div className="liq-list">{act.map(x => <SignalRow key={keyOf(x)} x={x} onOpen={open} />)}</div> : <p className="note">{w ? '' : 'Non segui questo titolo: tocca «Segui» per registrare i segnali e ricevere avvisi. '}Nessun segnale attivo. Le mosse compaiono qui dopo la candela di conferma e finiscono in Passati quando toccano stop o target.</p>}
        {past.length > 0 && <details className="fold"><summary>Passati <small>{past.length}</small></summary><div className="liq-list">{past.map(x => <SignalRow key={keyOf(x)} x={x} onOpen={open} />)}</div></details>}
        <AutoCard view={view} reload={reload} />
        {w && <details className="fold" open={!!draft || undefined}><summary>I tuoi disegni {manual.length > 0 && <small>{manual.length}</small>}</summary>
          <div className="chips">
            <button className="chip" onClick={() => draw({ type: 'range' }, 'top')}>Disegna un range</button>
            <button className="chip" onClick={() => draw({ type: 'level' }, 'p')}>Disegna un livello</button>
            {d.ranges.map(r => <button key={r.id} className="chip" onClick={() => { const m = manual.find(x => x.id === r.id); setDraft({ type: 'range', id: m?.id, from: r.from, top: m?.top ?? (r.top.lo + r.top.hi) / 2, bottom: m?.bottom ?? (r.bot.lo + r.bot.hi) / 2 }) }}>Correggi il range</button>)}
            {manual.map(m => <button key={m.id} className="chip mine" disabled={busy} onClick={() => setWatch({ manual: manual.filter(x => x.id !== m.id) })} aria-label="Togli il disegno">{m.type === 'level' ? `Livello ${fmtPrice(m.p)}` : `Range ${fmtPrice(m.bottom)}–${fmtPrice(m.top)}`}{m.type === 'range' && !d.ranges.some(r => r.id === m.id) ? ' (finito)' : ''} ✕</button>)}
          </div>
          {draft && <>
            <div className="liq-fields">{(draft.type === 'level' ? [['p', 'Livello']] : [['top', 'Bordo alto'], ['bottom', 'Bordo basso']]).map(([k, n]) => <div className="field" key={k}><label className="lab" htmlFor={`d-${k}`}>{n}</label><input id={`d-${k}`} type="number" step="any" value={draft[k] ?? ''} onChange={e => setDraft({ ...draft, [k]: num(e.target.value) ?? undefined })} /><button className={`chip ${pick === k ? 'active' : ''}`} onClick={() => draw(draft, k)}>dal grafico</button></div>)}</div>
            <div className="btns"><button className="btn ghost" onClick={() => { setDraft(null); setPick(null) }}>Annulla</button><button className="btn ghost gold" disabled={!okDraft || busy} onClick={follow}>Segui il disegno</button></div>
          </>}
          <p className="note">Range e livelli tuoi si sorvegliano con le stesse regole di quelli trovati dall'app.</p>
        </details>}
        {w && <AlertRules w={w} name={short(symbol)} usa={d.usa} busy={busy} onSave={setWatch} />}
      </>}
      {panel && d && <LiqPanel key={panel.n} symbol={symbol} tf={d.tf} sig={sig} start={panel.start} settings={view.settings} allowed={view.allowed} blocked={d.blocked} pick={pick} setPick={setPick} picked={picked} onPlan={setPlan} onDone={() => { reload(); fetchIt() }} onClose={close} />}
    </>
  )
}
function AlertRules({ w, name, usa, onSave, busy }) {
  const [ask, setAsk] = useState(false)
  const T = (k, t, n) => <label className="toggle" key={k}><span>{t}{n && <div className="note">{n}</div>}</span><input type="checkbox" checked={w[k]} disabled={busy || (k !== 'alerts' && !w.alerts)} onChange={() => onSave({ [k]: !w[k] })} /></label>
  return (
    <details className="fold"><summary>Avvisi per {name} <small>{w.alerts ? 'accesi' : 'spenti'}</small></summary>
      {T('alerts', 'Avvisami')}
      <div className="note" style={{ margin: '6px 0' }}>Comportamenti</div>
      <div className="chips">{KIND_LIST.map(k => <button key={k} className={`chip ${w.kinds.includes(k) ? 'active' : ''}`} aria-pressed={w.kinds.includes(k)} disabled={busy || !w.alerts} onClick={() => onSave({ kinds: w.kinds.includes(k) ? w.kinds.filter(x => x !== k) : [...w.kinds, k] })}>{KINDS[k].label}</button>)}</div>
      <div className="note" style={{ margin: '10px 0 6px' }}>Voto minimo</div>
      <div className="seg small">{GRADES.map(x => <button key={x} className={w.minGrade === x ? 'on' : ''} disabled={busy || !w.alerts} onClick={() => onSave({ minGrade: x })}>{x === 'A' ? 'solo A' : x === 'B' ? 'A e B' : 'tutti'}</button>)}</div>
      {T('onlyGood', 'Solo quelli convenienti', 'Niente avvisi se la strada fino al target è sotto il minimo scelto nelle Regole.')}
      {T('range', 'Range riconosciuto')}{T('sweep', 'Sweep in corso, aspetto la conferma')}{T('cancel', 'Setup annullato')}
      {usa && T('closed', 'Anche a borsa USA chiusa', 'Ci sono pochi scambi: di base i segnali si registrano senza notifica.')}
      {ask ? <><p className="note">I segnali già registrati restano. Perdi avvisi e disegni di {name}.</p><div className="btns"><button className="btn ghost" disabled={busy} onClick={() => setAsk(false)}>No</button><button className="btn ghost" disabled={busy} onClick={() => { setAsk(false); onSave(null) }}>Sì, smetti</button></div></> : <button className="btn ghost" style={{ marginTop: 12 }} disabled={busy} onClick={() => setAsk(true)}>Smetti di seguire {name}</button>}
    </details>
  )
}

// ---------- Storico ----------
const agg = (rows, R) => { const c = rows.filter(x => R(x) !== null && R(x) !== undefined), s = c.reduce((a, x) => a + R(x), 0); return { n: rows.length, c: c.length, win: c.length ? c.filter(x => R(x) > 0).length / c.length * 100 : null, sum: c.length ? s : null, avg: c.length ? s / c.length : null } }
const symOf = x => x.symbol || x.perp || LIQ_PERP
function Stats({ rows, R, head, cash = null, by = 'tipo' }) { // cash = cashback in R, a parte: non entra mai nel risultato
  const line = (name, list, k) => { const a = agg(list, R); return <tr key={k || name}><td>{name}</td><td className={a.avg > 0 ? 'up' : a.avg < 0 ? 'down' : ''}>{fmtSigned(a.avg)}</td><td className={a.sum > 0 ? 'up' : a.sum < 0 ? 'down' : ''}>{fmtSigned(a.sum, 1)}</td><td>{a.win === null ? '—' : `${Math.round(a.win)}%`}</td>{cash ? <td>{fmtSigned(list.filter(x => R(x) !== null && R(x) !== undefined).reduce((s, x) => s + (cash(x) || 0), 0), 1)}</td> : <td>{a.c}</td>}<td>{cash ? `${a.c} su ${a.n}` : a.n}</td></tr> }
  return <Table className="stats"><thead><tr><th>{head}</th><th>R medio</th><th>R totale</th><th>In utile</th><th>{cash ? 'Cashback' : 'Conclusi'}</th><th>{cash ? 'Conclusi' : 'Segnali'}</th></tr></thead><tbody>
    {by === 'titoli' && Object.keys(GROUPS).filter(k => rows.some(x => groupOf(symOf(x)) === k)).map(k => line(<b>{GROUPS[k]}</b>, rows.filter(x => groupOf(symOf(x)) === k), k))}
    {by === 'titoli' && [...new Set(rows.map(symOf))].map(k => [k, rows.filter(x => symOf(x) === k)]).sort((a, b) => b[1].length - a[1].length).map(([k, l]) => line(short(k), l, k))}
    {by !== 'titoli' && <>
    {KIND_LIST.filter(k => rows.some(x => x.kind === k)).map(k => line(KINDS[k].label, rows.filter(x => x.kind === k), k))}
    {GRADES.filter(k => rows.some(x => x.grade === k)).map(k => line(`Voto ${k}`, rows.filter(x => x.grade === k), k))}</>}
    {line(<b>Totale</b>, rows, 'tot')}
  </tbody></Table>
}
// Le tre uscite sugli stessi segnali e sulle stesse candele da 1 minuto
function ExitCompare({ rows }) {
  const done = rows.filter(r => r.x && r.x.b !== null && r.x.n !== null && r.x.s !== null), be = rows.filter(r => r.x?.be === true).length, no = rows.filter(r => r.x?.be === false).length, amb = done.filter(r => r.x.amb).length, ambS = done.filter(r => r.x.ambS).length
  if (!be && !no) return null
  const sum = k => done.reduce((a, r) => a + r.x[k], 0), win = k => done.filter(r => r.x[k] > 0.02).length
  return <>
    <h2 className="section-title">Confronto delle uscite</h2>
    <p className="note">{be} segnali su {be + no} hanno raggiunto il pareggio prima dello stop. Sotto, i {done.length} conclusi con tutte e tre le uscite, su candele da 1 minuto e al netto dei costi.</p>
    {done.length > 0 && <Table className="stats"><thead><tr><th>Uscita</th><th>R totale</th><th>R medio</th><th>In utile</th></tr></thead><tbody>{[['n', 'Pareggio e segui'], ['b', 'Vecchia uscita (stop o target)'], ['s', 'Stretta']].map(([k, n]) => <tr key={k}><td>{n}</td><td className={sum(k) > 0 ? 'up' : 'down'}>{fmtSigned(sum(k), 1)}</td><td className={sum(k) > 0 ? 'up' : 'down'}>{fmtSigned(sum(k) / done.length)}</td><td>{Math.round(win(k) / done.length * 100)}%</td></tr>)}</tbody></Table>}
    {(amb > 0 || ambS > 0) && <p className="note">Casi dubbi, contati al peggio: {amb} con le prime due uscite, {ambS} con la stretta. In quella candela non si sa cosa è stato toccato prima.</p>}
  </>
}
const TradeList = ({ list }) => <div className="liq-list" style={{ marginTop: 8 }}>{list.map(t => <div className="row" key={t.id}><span><span className={t.side > 0 ? 'up' : 'down'}>{t.side > 0 ? '▲' : '▼'}</span> <b>{short(t.perp)}</b> {t.reason}<div className="note">{new Date(t.openedAt).toLocaleString('it-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {fmtPrice(t.entry)} → {fmtPrice(t.exit)}{t.sig ? ` · ${KINDS[t.sig.kind].label} ${t.sig.grade}` : ' · senza segnale'}{t.handled && t.auto ? ' · aperto dall\'automatico' : ''}{t.warnings?.includes('contro') ? ' · contro il suggerimento' : ''}{t.final ? '' : ' · provvisorio'}</div><LiqMoves t={t} /></span><span className={`mono ${t.pnl >= 0 ? 'up' : 'down'}`}>{fmtSigned(t.pnl)} USDT<div className="note">{fmtSigned(t.R, 1)}R</div></span></div>)}</div>
function History({ view, go }) {
  const [rows, setRows] = useState(null), [auto, setAuto] = useState(null), [err, setErr] = useState(null), [kind, setKind] = useState(''), [n, setN] = useState(40), [group, setGroup] = useState(''), [title, setTitle] = useState('')
  useEffect(() => { get('/api/liq/signals').then(x => { setRows(x.signals); setAuto(x.auto) }).catch(e => setErr(e.message)) }, [])
  const ok = x => (!group || groupOf(symOf(x)) === group) && (!title || symOf(x) === title)
  const mine = (view?.trades.closed || []).map(t => ({ ...t, kind: t.sig?.kind || null, grade: t.sig?.grade || null })).filter(ok), all = rows || [], sel = all.filter(ok), list = sel.filter(x => !kind || x.kind === kind)
  if (err) return <div className="warn">{err}</div>
  if (!rows) return <div className="card empty">Carico lo storico…</div>
  return (
    <>
      <h2 className="section-title">Segnali dell'app</h2>
      <TitleFilter rows={[...all, ...(view?.trades.closed || [])]} of={symOf} group={group} title={title} onGroup={setGroup} onTitle={setTitle} groupOf={groupOf} />
      <p className="note">Risultato di ogni segnale con l'uscita «Pareggio e segui», anche se non sei entrato. In R al netto delle commissioni: 1R è la perdita allo stop. Il cashback (30%) è a parte. Candele da 1 minuto; nel dubbio conta il caso peggiore. Un segnale appena finito può restare «in calcolo» una decina di minuti.</p>
      {sel.length ? <><Stats rows={sel} R={x => x.x?.n} cash={x => x.cb} head="Comportamento e voto" />{!title && new Set(sel.map(symOf)).size > 1 && <Stats by="titoli" rows={sel} R={x => x.x?.n} cash={x => x.cb} head="Gruppo e titolo" />}</> : <div className="card empty">Ancora nessun segnale. Arrivano mentre l'app sorveglia i titoli che segui.</div>}
      {sel.length > 0 && <>
        <div className="chips" style={{ margin: '12px 0 8px' }}>{['', ...KIND_LIST].map(k => <button key={k} className={`chip ${kind === k ? 'active' : ''}`} onClick={() => setKind(k)}>{k ? KINDS[k].label : 'Tutti'}</button>)}</div>
        <div className="liq-list">{list.slice(0, n).map(x => <SignalRow key={x.id} x={x} title onOpen={() => go({ s: x.symbol, sig: x.id })} />)}</div>
        {list.length > n && <button className="btn ghost" onClick={() => setN(n + 60)}>Mostra altri</button>}
      </>}
      {sel.length > 0 && <ExitCompare rows={sel} />}
      {[['Trade automatici', mine.filter(t => t.auto && !t.handled), 'Nessun trade automatico chiuso.'], ['Trade aperti da te', mine.filter(t => !t.auto && !t.handled), 'Nessun trade tuo chiuso in questa sezione.'], ['Presi in mano', mine.filter(t => t.handled), 'Nessun trade preso in mano.']].map(([h, l, none]) => <Fragment key={h}>
        <h2 className="section-title">{h}</h2>
        {l.length ? <><Stats rows={l} R={x => x.R} head={h} />{!title && new Set(l.map(symOf)).size > 1 && <Stats by="titoli" rows={l} R={x => x.R} head="Gruppo e titolo" />}<TradeList list={l} /></> : <div className="card empty">{none}</div>}
      </Fragment>)}
      {auto && <AutoHistory a={auto} />}
    </>
  )
}

// ---------- Regole ----------
const FIELDS = [['capital', 'Capitale della sezione', 'USDT', 'Su questa cifra si calcolano rischio e perdita del giorno.'], ['riskPct', 'Rischio per trade', '%', 'Perdita allo stop, costi compresi.'], ['dayLossPct', 'Perdita del giorno', '%', 'A mano serve una seconda conferma, in automatico non si entra più.'], ['pauseMin', 'Pausa dopo due perdite di fila', 'min', 'Contano solo le perdite oltre 0,25R: i pareggi no.'], ['minRR', 'Spazio minimo fino al target', 'x stop', 'Strada libera rispetto allo stop, tolti i costi (R:R netto). Sotto, il segnale è «poco conveniente».'], ['leverage', 'Leva di partenza', 'x', 'La scegli comunque a ogni trade.'], ['pvMax', 'Posizioni insieme nella Prova', '', 'Una per titolo, da 1 a 10.']]
const EXIT_FIELDS = [['beMargin', 'Scatto oltre il pareggio', '%', 'Lo stop va al pareggio quando il prezzo lo supera di tanto.'], ['trailAtr', 'Distanza dello stop', 'ATR', '14 candele da 5 minuti.'], ['trailMin', 'Distanza minima', '%', 'Uguale alla massima: distanza fissa, l\'ATR non conta.'], ['trailMax', 'Distanza massima', '%'], ['trailTight', 'Distanza dopo il target', '%'], ['stopStep', 'Spostamento minimo', '%', 'Lo stop si aggiorna solo se migliora almeno di tanto.']]
const AUTO_FIELDS = [['autoLev', 'Leva', 'x'], ['autoMax', 'Posizioni insieme', '', 'Una per titolo.'], ['autoLate', 'Ritardo massimo del segnale', 'min'], ['autoAway', 'Prezzo spostato al massimo', '%', 'Rispetto alla distanza dello stop.']]
const TIGHT_FIELDS = [['sMargin', 'Scatto oltre il pareggio', '%'], ['sAtr', 'Distanza dello stop', 'ATR'], ['sMin', 'Distanza minima', '%'], ['sMax', 'Distanza massima', '%']]
function Rules({ view, reload }) {
  const [f, setF] = useState(() => ({ ...view.settings })), [msg, setMsg] = useState(null), [ask, setAsk] = useState(null), [busy, setBusy] = useState(false)
  const saved = useRef(exitOf(view.settings)) // valori dell'uscita prima di salvare
  const put = async (patch = {}) => { const s = { ...f, ...patch, autoPerps: null }; setF(s); setMsg(null); try { const r = await post('/api/liq/settings', { settings: s }); setF(r.settings); setMsg('Salvato.'); reload(); await offer(exitOf(r.settings)) } catch (e) { setMsg(e.message) } }
  // uscita cambiata con una posizione aperta: si chiede se vale anche per quella
  const offer = async now => {
    const same = JSON.stringify(now) === JSON.stringify(saved.current)
    saved.current = now
    if (same) return
    const [p, v] = await Promise.all([get('/api/liq/prova'), get('/api/liq/view')]), who = [...v.trades.open.filter(t => t.rule && !t.hand).map(t => `${t.side > 0 ? 'Long' : 'Short'} ${short(t.perp)} nel Reale`), ...p.list.map(t => `${t.side > 0 ? 'Long' : 'Short'} ${short(t.perp)} nella Prova`)]
    if (who.length) setAsk(who)
  }
  const apply = async () => { setBusy(true); try { await post('/api/liq/exit/apply', {}); setMsg('Salvato e applicato anche alle posizioni aperte.'); setAsk(null); reload() } catch (e) { setMsg(e.message); setAsk(null) } finally { setBusy(false) } }
  const row = ([k, t, u, n]) => <label className="toggle" key={k}><span>{t}{n && <div className="note">{n}</div>}</span><span className="input-suffix liq-short"><input inputMode="decimal" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value.replace(',', '.') })} />{u && <span>{u}</span>}</span></label>
  return (
    <div className="card">
      {FIELDS.map(row)}
      <label className="toggle"><span>Blocca a perdita del giorno raggiunta<div className="note">Spento: avviso e seconda conferma. Acceso: fino a domani non si apre.</div></span><input type="checkbox" checked={f.dayBlock} onChange={() => put({ dayBlock: !f.dayBlock })} /></label>
      <label className="toggle"><span>Uscita «Pareggio e segui»<div className="note">Vale per le posizioni nuove. Se cambi i valori dell'uscita, ti chiedo se usarli anche per quelle aperte. Spenta: stop e target fissi su Bitunix.</div></span><input type="checkbox" checked={f.exitOn} onChange={() => put({ exitOn: !f.exitOn })} /></label>
      <details className="fold"><summary>Automatico: quali segnali</summary>
        <div className="note" style={{ margin: '12px 0 6px' }}>Comportamenti</div>
        <div className="chips">{KIND_LIST.map(k => { const on = f.autoKinds.includes(k); return <button key={k} className={`chip ${on ? 'active' : ''}`} aria-pressed={on} onClick={() => setF({ ...f, autoKinds: on ? f.autoKinds.filter(x => x !== k) : [...f.autoKinds, k] })}>{KINDS[k].label}</button> })}</div>
        <div className="note" style={{ margin: '12px 0 6px' }}>Voto minimo</div>
        <div className="seg small">{GRADES.map(x => <button key={x} className={f.autoGrade === x ? 'on' : ''} onClick={() => setF({ ...f, autoGrade: x })}>{x === 'A' ? 'solo A' : x === 'B' ? 'A e B' : 'tutti'}</button>)}</div>
        <label className="toggle"><span>Solo quelli convenienti<div className="note">Strada fino al target almeno {f.minRR} volte lo stop, tolti i costi.</div></span><input type="checkbox" checked={f.autoGood} onChange={() => setF({ ...f, autoGood: !f.autoGood })} /></label>
        {(!f.autoGood || f.autoGrade === 'C') && <div className="warn">Così entra anche quando l'app suggerisce di stare fuori, dal lato del segnale. «Aspetta il retest» resta escluso.</div>}
        {AUTO_FIELDS.map(row)}
        <p className="note">Vale dopo Salva, su tutti i titoli che segui e che accettano ordini via API. A borsa USA chiusa «Vero» non apre azioni, se non hai acceso i loro avvisi. Il margine si calcola dal rischio per trade. L'uscita è sempre «Pareggio e segui».</p>
      </details>
      {f.exitOn && <details className="fold"><summary>Valori dell'uscita</summary>{EXIT_FIELDS.map(row)}</details>}
      <details className="fold"><summary>Uscita stretta <small>solo confronto nello storico</small></summary>{TIGHT_FIELDS.map(row)}</details>
      {ask && <Sheet title={ask.length === 1 ? 'Applicare alla posizione aperta?' : 'Applicare alle posizioni aperte?'} onClose={() => (busy ? false : setAsk(null))}>
        <p className="body">I valori nuovi dell'uscita sono salvati per le prossime posizioni. Vuoi usarli anche per {ask.join(', ')}?</p>
        <p className="note">Lo stop non torna mai indietro: se con i valori nuovi starebbe più lontano, resta dov'è.</p>
        <div className="btns"><button className="btn ghost" disabled={busy} onClick={() => setAsk(null)}>Solo le prossime</button><button className="btn" disabled={busy} onClick={apply}>{busy ? 'Applico…' : ask.length === 1 ? 'Sì, anche questa' : 'Sì, anche queste'}</button></div>
      </Sheet>}
      <button className="btn" onClick={() => put()}>Salva</button>{msg && <div className="note" role="status" style={{ marginTop: 8 }}>{msg}</div>}
      <p className="note">Rischi {fmtUsd(f.capital * f.riskPct / 100)} USDT a trade, {fmtUsd(f.capital * f.dayLossPct / 100)} USDT al giorno. Stop, margine isolato e controlli sull'exchange sono sempre attivi e non si spengono.</p>
    </div>
  )
}

export default function Liquidity() {
  const [params, setParams] = useSearchParams()
  const [authed, setAuthed] = useState(() => !!load('adminCode', '')), [view, setView] = useState(null), [err, setErr] = useState(null), [find, setFind] = useState(false), [bell, setBell] = useState(false), [provaPos, setProvaPos] = useState([])
  const tab = TABS.some(x => x[0] === params.get('tab')) ? params.get('tab') : 'sorveglia', main = tab === 'sorveglia', chart = main || tab === 'prova'
  // titolo aperto: quello del segnale o dell'indirizzo, altrimenti l'ultimo guardato
  const asked = String(params.get('sig') || '').split(':')[1] || params.get('s'), symbol = /^[A-Z0-9]{2,24}$/.test(asked || '') ? asked : load('liqSym', LIQ_PERP)
  if (chart) feed.use(symbol)
  useEffect(() => { if (chart) save('liqSym', symbol) }, [symbol, chart])
  const go = p => { setParams(p); if (!p.k) window.scrollTo(0, 0) }
  const pick = s => { setFind(false); setParams({ ...(tab === 'prova' ? { tab } : {}), s }, { replace: true }); window.scrollTo(0, 0) }
  const reload = useCallback(() => get('/api/liq/view').then(x => { setView(x); setErr(null) }).catch(e => { if (/codice/i.test(e.message)) setAuthed(false); else setErr(e.message) }), [])
  const open = view?.trades.open || [], due = useStopDue(open.filter(t => t.rise && !t.hand)) // stop che sta per muoversi: la pagina lo mostra subito
  useEffect(() => { if (!authed) return; reload(); const id = setInterval(() => { if (!document.hidden) reload() }, due ? 1000 : view?.follow ? 5000 : view?.slow ? 60000 : 20000); return () => clearInterval(id) }, [authed, reload, view?.slow, !!view?.follow, due])
  if (!authed && tab !== 'guida') return <Gate onOk={() => setAuthed(true)} />
  const marks = Object.fromEntries((tab === 'prova' ? provaPos : open).map(t => [t.perp, t.side]))
  return (
    <div className="liq">
      {!chart && <h1 className="page-title">Liquidità</h1>}
      <div className="seg" role="tablist">{TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={`${tab === k ? 'on' : ''} ${k === 'prova' ? 'is-prova' : ''}`} onClick={() => go(k === 'sorveglia' ? {} : { tab: k })}>{t}</button>)}</div>
      {err && <div className="warn">{err}</div>}
      {tab === 'guida' && <LiqGuide open={params.get('k')} />}
      {tab !== 'guida' && !view && !err && <div className="card empty">Carico la sezione…</div>}
      {chart && view && <TitleBar list={view.list} symbol={symbol} marks={marks} onPick={pick} onSearch={() => setFind(true)} />}
      {chart && view?.list.length > 0 && <AlertsLine list={view.list} onOpen={() => setBell(true)} />}
      {tab === 'prova' && view && <Suspense fallback={<div className="card empty">Apro la Prova…</div>}><LiqProva view={view} symbol={symbol} onTitle={pick} onPositions={setProvaPos} /></Suspense>}
      {tab === 'storico' && view && <History view={view} go={go} />}
      {tab === 'regole' && view && <><Rules view={view} reload={reload} /><div className="card"><PushPanel /></div></>}
      {main && view && <><Title key={symbol} view={view} symbol={symbol} params={params} reload={reload} onTitle={pick} /><div className="card"><PushPanel /></div></>}
      {bell && view && <AlertsSheet list={view.list} onClose={() => setBell(false)} reload={reload} />}
      {find && view && <TitleSearch view={view} symbol={symbol} onPick={pick} onClose={() => setFind(false)} reload={reload} />}
    </div>
  )
}
