// Scheda «Prova» di Liquidità: conto finto da 2000 USDT, più posizioni insieme (una per titolo). Si apre sul grafico; riusa prezzo in tempo reale, grafico, segnali e regole
// dell'uscita. Chiama solo le rotte /api/liq/prova (server/liquidity-paper.js), che non possono inviare ordini.
// Colore azzurro (--prova) e scritta PROVA sempre in vista nella barra in alto dell'app (Layout.jsx): non si confonde con il Reale e non copre niente.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { get, post, fmtPrice, fmtUsd, fmtSigned } from '../lib/api.js'
import { load, save } from '../lib/store.js'
import { feed, useLive } from '../lib/live.js'
import { useQuotes, useStopDue, useTicks } from '../lib/quotes.js'
import { lineTags } from '../lib/tags.js'
import { KINDS, PHASES } from '@shared/liquidity.js'
import { paperQuote, paperStats, paperPhase, netAt, upnlAt, byTitle, byGroup, resultOf, HOW_NAME } from '@shared/paper.js'
import { shortOf, groupOf, GROUPS as TITLE_GROUPS } from '@shared/titles.js'
import Head from './LiqHead.jsx'
import Sheet, { Mini } from './Sheet.jsx'
import Table from './Table.jsx'
import PushPanel from './PushPanel.jsx'
import { SignalInfo, SignalMini } from './LiqTrade.jsx'
import { TitleFilter } from './LiqTitles.jsx'
import LiqNotices, { mutedText } from './LiqNotices.jsx'
import LiqMoves, { lagText, closeLag } from './LiqMoves.jsx'
import ProvaCurve from './ProvaCurve.jsx'
const LiqChart = lazy(() => import('./LiqChart.jsx'))

const num = s => { const v = parseFloat(String(s).replace(/[’'\s]/g, '').replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : null }
const sideName = s => (s > 0 ? 'Long' : 'Short'), tone = v => (v > 0 ? 'up' : v < 0 ? 'down' : '')
const when = t => new Date(t).toLocaleString('it-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const R1 = v => (v === null || v === undefined ? '' : `${fmtSigned(Math.abs(v) < 0.05 ? 0 : v, 1)}R`)
const cap = u => (u === null ? 'muted' : tone(u))
// guadagno adesso: al prezzo vero di acquisto o vendita del book, come se si chiudesse ora
const gainOf = (t, q) => upnlAt(t, q[t.perp] || t.now)

function Money({ v, total }) {
  const n = v.list.length, cash = v.cash + v.list.reduce((a, t) => a + t.feeIn * 0.3, 0)
  return (
    <dl className="pv-money">
      <div><dt>Saldo</dt><dd>{fmtUsd(v.balance)}</dd></div>
      <div><dt>{n > 1 ? `${n} posizioni aperte` : 'Posizione aperta'}</dt><dd className={n ? cap(total) : 'muted'}>{n ? (total === null ? '—' : fmtSigned(total)) : 'nessuna'}</dd></div>
      <div className="alt"><dt>Saldo libero</dt><dd>{fmtUsd(v.free)}{n > 0 && <small>margine usato {fmtUsd(v.used)}</small>}</dd></div>
      <div className="alt"><dt>Cashback, a parte</dt><dd>{fmtSigned(cash)}<small>totale {fmtUsd(v.balance + (total || 0) + cash)}</small></dd></div>
    </dl>
  )
}

// Tutte le posizioni aperte, con «Chiudi ora» per ognuna: nella pagina e nel pannello che si apre dalla barra in basso
function Positions({ list, q, hits, symbol, busy, onTitle, onClose }) {
  return <div className="liq-list pv-open">{list.map(t => { const u = gainOf(t, q); return <div className="row" key={t.id}>
    <button className="go" onClick={() => onTitle(t.perp)} aria-label={`Apri il grafico di ${shortOf(t.perp)}`}><b>{shortOf(t.perp)}{t.perp === symbol ? ' (qui)' : ''}</b><small><span className={t.side > 0 ? 'up' : 'down'}>{sideName(t.side)} {t.lev}x</span>, stop {fmtPrice(t.stop)}</small></button>
    <span className="mono live-num">{hits[t.id] ? <b className="down">Stop toccato</b> : <><b className={cap(u)}>{u === null ? '—' : fmtSigned(u)}</b><small>{u === null ? '' : R1(u / t.risk)}</small></>}</span>
    <button className="btn ghost pv-ghost" disabled={busy} onClick={() => onClose(t)}>Chiudi ora</button></div> })}</div>
}

// Entrata: leva e margine, numeri che si muovono con il prezzo, un solo pulsante
function Order({ name, side, setSide, sig, plan, live, err, busy, onOpen, onQuote }) {
  const [lev, setLev] = useState(() => String(load('pvLev', plan?.lev || 7))), [mg, setMg] = useState('')
  // si compra e si vende contro il book: quello in diretta, o quello appena letto dal server
  const book = live?.book || plan?.book, px = book ? (book.a[0][0] + book.b[0][0]) / 2 : plan?.price, st = plan?.stops[side]
  const q = plan && px > 0 ? paperQuote({ side, lev: num(lev) || plan.lev, margin: num(mg) }, { ...plan, price: px, book, stop: st.stop }) : null
  useEffect(() => { if (q) onQuote({ entry: q.entry, stop: q.stop, be: q.be, liq: q.liq }) }, [side, st?.stop, q?.entry.toPrecision(7), q?.liq?.toPrecision(5)])
  useEffect(() => () => onQuote(null), [])
  const L = side > 0 ? 'long' : 'short', go = () => onOpen({ side, leverage: q.lev, margin: num(mg) || q.advice, sigId: sig?.id || null, seen: q.stop })
  const read = !q || err || q.blocks.length > 0 || q.over || plan.busy || q.spread > 0.05 // c'è qualcosa da leggere prima: da ridotto non si apre
  return (
    <>
      <Mini>{open => <><span><b className={side > 0 ? 'up' : 'down'}>{sideName(side)} {name}</b><small>{q ? <>Perdi <b className="down">{fmtUsd(q.loss)} USDT</b> finti</> : 'Conto finto'}</small></span>{read ? <button className="btn pv-btn" onClick={open}>Leggi</button> : <button className={`btn liq-${L}`} disabled={busy} onClick={go}>{busy ? 'Apro…' : `Apri ${L}`}</button>}</>}</Mini>
      <p className="pv-fake">Conto finto: nessun ordine vero</p>
      <div className="liq-sides">{[1, -1].map(x => <button key={x} className={`${x > 0 ? 'long' : 'short'} ${side === x ? 'on' : ''}`} aria-pressed={side === x} disabled={busy} onClick={() => setSide(x)}>{sideName(x)}{sig?.side === x && !sig.outcome && <small>lato del segnale</small>}</button>)}</div>
      {err && <div className="warn bad" role="alert">{err}</div>}
      {!q ? !err && <p className="note">Calcolo stop e numeri…</p> : <>
        <div className="liq-fields pv-two">
          <label className="field"><span className="lab">Leva{q.maxLev ? ` (max ${q.maxLev}x)` : ''}</span><input inputMode="numeric" value={lev} onChange={e => { setLev(e.target.value); if (num(e.target.value)) save('pvLev', num(e.target.value)) }} /></label>
          <label className="field"><span className="lab">Margine USDT</span><input inputMode="decimal" value={mg} placeholder={q.advice ? String(q.advice) : ''} onChange={e => setMg(e.target.value)} /></label>
        </div>
        <dl className="liq-nums">
          <div className="hot"><dt>Perdi allo stop</dt><dd className="down">−{fmtUsd(q.loss)} USDT<small>{fmtUsd(q.lossPct)}% del saldo, costi compresi</small></dd></div>
          <div className="hot"><dt>Stop</dt><dd>{fmtPrice(q.stop)}<small>{st.why}</small></dd></div>
          <div><dt>Margine consigliato</dt><dd>{fmtUsd(q.advice)}<small>per rischiare lo {fmtUsd(plan.riskPct, 1)}%</small></dd></div>
          <div><dt>Entrata adesso</dt><dd>{fmtPrice(q.entry)}<small>differenza tra acquisto e vendita {fmtUsd(q.spread, 3)}%</small></dd></div>
          <div><dt>Commissioni</dt><dd>{fmtUsd(q.fees)}<small>entrata e uscita</small></dd></div>
          <div><dt>Liquidazione</dt><dd>{fmtPrice(q.liq)}<small>margine {fmtUsd(q.margin)}, liberi {fmtUsd(plan.free)}</small></dd></div>
          <div><dt>Pareggio netto</dt><dd>{fmtPrice(q.be)}<small>quantità {q.qty} {name}</small></dd></div>
        </dl>
        {q.blocks.map(b => <div className="warn bad" key={b}>{b}</div>)}
        {!q.blocks.length && q.over && <div className="warn">Rischi più dello {fmtUsd(plan.riskPct, 1)}% del saldo.</div>}
        {plan.busy && <div className="warn">{plan.busy}.</div>}
        {q.spread > 0.05 && <div className="warn">Pochi ordini su questo titolo: entrare e uscire costa circa {fmtUsd(q.spread, 2)}% in più, già contato.</div>}
        <button className={`btn pv-go liq-${L}`} disabled={busy || q.blocks.length > 0 || !!plan.busy} onClick={go}>{busy ? 'Apro…' : `Apri ${L} in Prova a ${fmtPrice(q.entry)}`}</button>
        <p className="note">Entra subito, al prezzo vero di chi vende o compra su Bitunix. Nessun target: lo stop va al pareggio, poi segue.</p>
      </>}
    </>
  )
}

function Position({ v, t, busy, onAuto, onMove }) {
  const [edit, setEdit] = useState(''), at = netAt(t, t.stop), p = num(edit), phase = paperPhase(t)
  return (
    <div className="card pv-pos">
      <div className="row"><span><span className={`pill ${t.side > 0 ? 'long' : 'short'}`}>{sideName(t.side)} {t.lev}x</span> <b>{shortOf(t.perp)}</b> <small className="sec">{t.src === 'segnale' ? `da segnale, ${KINDS[t.sig?.kind]?.label || ''}` : 'idea mia'}</small></span><span className="sec">{when(t.openedAt)}</span></div>
      <div className={`liq-phase ${t.manual ? 'hand' : phase}`} role="status"><b>{t.manual ? 'Stop manuale' : PHASES[phase]}</b><small>{t.manual ? 'L\'app non lo tocca più: lo sposti tu.' : phase === 'attesa' ? `Lo stop va al pareggio quando il prezzo ${t.side > 0 ? 'supera' : 'scende sotto'} ${fmtPrice(t.be * (1 + t.side * t.rule.beMargin / 100))}.` : phase === 'pareggio' ? 'Costi compresi, da qui non dovresti più perdere.' : 'Lo stop segue il prezzo migliore e non torna indietro.'}</small></div>
      <div className="pos-grid"><span>Entrata<br /><b className="mono">{fmtPrice(t.entry)}</b></span><span>Pareggio netto<br /><b className="mono">{fmtPrice(t.be)}</b></span><span>Stop<br /><b className="mono">{fmtPrice(t.stop)}</b><small className="liq-rise">{t.manual ? 'fermo, lo sposti tu' : t.rise ? `${phase === 'attesa' ? 'al pareggio' : t.side > 0 ? 'sale' : 'scende'} da ${fmtPrice(t.rise)}` : ''}</small></span><span>Liquidazione<br /><b className="mono">{fmtPrice(t.liq)}</b></span></div>
      <div className="kv"><span className="sec">Se scatta lo stop</span><span className={`mono ${tone(at)}`}>{fmtSigned(at)} USDT, {R1(at / t.risk)}</span></div>
      <div className="kv"><span className="sec">Margine</span><span className="mono">{fmtUsd(t.margin)} USDT</span></div>
      <div className="kv"><span className="sec">Commissione d'entrata</span><span className="mono">{fmtUsd(t.feeIn)}</span></div>
      <div className="kv"><span className="sec">Funding</span><span className="mono">{fmtSigned(t.fund)}</span></div>
      {v.fresh === false && <div className="warn">Il controllo ogni secondo si era fermato: sta ripartendo e recupera dalle candele da 1 minuto, contando il caso peggiore.</div>}
      <LiqMoves t={t} />
      {t.manual && <button className="btn ghost pv-ghost" disabled={busy} onClick={onAuto}>Torna automatico</button>}
      <details className="fold"><summary>Scrivi il prezzo dello stop</summary><p className="note">Oppure trascina la sua etichetta sul grafico.</p><div className="liq-fields pv-two"><label className="field"><span className="lab">Nuovo stop</span><input inputMode="decimal" value={edit} placeholder={String(t.stop)} onChange={e => setEdit(e.target.value)} /></label><button className="btn ghost pv-ghost" disabled={!p || busy} onClick={() => { onMove(p); setEdit('') }}>Mostra</button></div></details>
    </div>
  )
}

function TradeInfo({ t }) {
  const L = [['Titolo', shortOf(t.perp)], ['Entrata', `${fmtPrice(t.entry)} · ${when(t.openedAt)}`], ['Uscita', `${fmtPrice(t.exit)} · ${when(t.closedAt)}`], ['Motivo', `${HOW_NAME[t.how]}${t.amb ? ' (caso dubbio, contato al peggio)' : ''}`], ['Origine', t.src === 'segnale' ? `Da segnale: ${KINDS[t.sig?.kind]?.label || ''} ${t.sig?.grade || ''}` : 'Idea mia'], ['Stop spostato a mano', t.moved ? `sì, ${t.moved} ${t.moved === 1 ? 'volta' : 'volte'}${t.widened ? ', anche allontanato' : ''}` : 'no'], ['Pareggio raggiunto', t.be ? 'sì' : 'no'], ...(t.lag?.n ? [['Ritardo dello stop', lagText(t.lag)]] : []), ...(closeLag(t) ? [['Stop', closeLag(t)]] : []), ['Massimo guadagno toccato', `${fmtSigned(t.maxGain)} USDT`], ['Lordo', fmtSigned(t.gross)], ['Commissioni', `−${fmtUsd(t.fees)}`], ['Funding', fmtSigned(t.fund)], ['Netto', `${fmtSigned(t.pnl)} USDT, ${R1(t.R)}`], ['Cashback, a parte', fmtSigned(t.cash)]]
  return <>
    {L.map(([a, b]) => <div className="kv" key={a}><span className="sec">{a}</span><span className="mono">{b}</span></div>)}
    {t.how === 'me' && <div className="kv"><span className="sec">Lasciando fare allo stop</span><span className="mono">{t.ghost?.end ? `${fmtSigned(t.ghost.end.pnl)} USDT, ${R1(t.ghost.end.R)} (${HOW_NAME[t.ghost.end.how].toLowerCase()})` : 'non ancora finita'}</span></div>}
    <LiqMoves t={t} />
    {t.gaps > 0 && <p className="note">Il controllo si è interrotto durante il trade: quel tratto è ricostruito dalle candele da 1 minuto, contando il caso peggiore.</p>}
  </>
}

const GROUPS = [['sig', 'Da segnale'], ['idea', 'Idee mie'], ['auto', 'Stop automatico'], ['hand', 'Stop spostato a mano'], ['me', 'Chiusi da me'], ['stop', 'Chiusi dallo stop']]
function History({ v, data, run, setRun, onTrade, onReset }) {
  const [n, setN] = useState(20), [group, setGroup] = useState(''), [title, setTitle] = useState('')
  const rows = useMemo(() => (data?.trades || []).filter(t => (!group || groupOf(t.perp) === group) && (!title || t.perp === title)), [data, group, title])
  const s = useMemo(() => (data ? paperStats(rows, data.start) : null), [data, rows])
  if (!s) return <div className="card empty">Carico lo storico…</div>
  const line = (k, name, g) => <tr key={k}><td>{name}</td><td className={g.n ? tone(g.net) : ''}>{g.n ? fmtSigned(g.net) : '—'}</td><td>{fmtSigned(g.R)}</td><td>{pct(g.win)}</td><td>{pct(g.even)}</td><td>{g.n}</td></tr>
  const pct = x => (x === null ? '—' : `${Math.round(x)}%`), T = [['Lordo', s.gross], ['Commissioni', -s.fees], ['Funding', s.fund], ['Netto', s.net, 1], ['Cashback', s.cash], ['Netto con cashback', s.net + s.cash, 1]]
  return (
    <>
      <h2 className="section-title">Storico della Prova</h2>
      {v.old.length > 0 && <label className="field pv-run"><span className="lab">Quale prova</span><select value={run || ''} onChange={e => setRun(e.target.value || null)}><option value="">Quella in corso</option>{[...v.old].reverse().map(o => <option key={o.run} value={o.run}>{`Dal ${new Date(o.from).toLocaleDateString('it-CH')}: ${o.n} trade, ${fmtSigned(o.net)} USDT`}</option>)}</select></label>}
      <TitleFilter rows={data.trades} of={t => t.perp} group={group} title={title} onGroup={setGroup} onTitle={setTitle} groupOf={groupOf} />
      {!s.n ? <div className="card empty">Ancora nessun trade chiuso.</div> : <>
        <div className="card">
          <div className="pv-tot">{T.map(([k, x, b]) => <div key={k} className={b ? 'b' : ''}><span>{k}</span><b className={b ? tone(x) : ''}>{fmtSigned(x)}</b></div>)}</div>
          <div className="pv-bar3" role="img" aria-label={`vinti ${pct(s.win)}, pari ${pct(s.even)}, persi ${pct(s.lose)}`}>{[['win', s.win], ['even', s.even], ['lose', s.lose]].map(([k, x]) => x > 0 && <i key={k} className={k} style={{ flexGrow: x }} />)}</div>
          <p className="note">{s.n} trade: vinti {pct(s.win)}, in pareggio {pct(s.even)}, persi {pct(s.lose)}. R medio {fmtSigned(s.R)}. Calo massimo {fmtUsd(s.dd)} USDT ({fmtUsd(s.ddPct, 1)}%).</p>
          <ProvaCurve curve={s.curve} />
        </div>
        <Table className="stats"><thead><tr><th>Confronto</th><th>Netto</th><th>R medio</th><th>Vinti</th><th>Pari</th><th>Trade</th></tr></thead><tbody>{GROUPS.map(([k, name]) => line(k, name, s.groups[k]))}</tbody></Table>
        {!title && new Set(rows.map(t => t.perp)).size > 1 && <Table className="stats"><thead><tr><th>Gruppo e titolo</th><th>Netto</th><th>R medio</th><th>Vinti</th><th>Pari</th><th>Trade</th></tr></thead><tbody>{byGroup(rows).map(([k, g]) => line(k, <b>{TITLE_GROUPS[k]}</b>, g))}{byTitle(rows).map(([k, g]) => line(k, shortOf(k), g))}</tbody></Table>}
        {s.groups.me.n > 0 && <p className="body">{s.ghost.n > 0 ? <>{s.ghost.n === 1 ? 'Quello chiuso da te ha fatto' : `I ${s.ghost.n} chiusi da te hanno fatto`} <b className={tone(s.ghost.mine)}>{fmtSigned(s.ghost.mine)} USDT</b>. Lasciando fare allo stop: <b className={tone(s.ghost.stop)}>{fmtSigned(s.ghost.stop)} USDT</b>.</> : 'Sto ancora seguendo i trade chiusi da te, per dirti come sarebbero finiti con lo stop.'}{s.ghost.n > 0 && s.ghost.wait > 0 && (s.ghost.wait === 1 ? ' Un altro non è ancora finito.' : ` Altri ${s.ghost.wait} non sono ancora finiti.`)}</p>}
        {s.n < 30 && <p className="note">Con meno di una trentina di trade questi confronti possono essere solo caso.</p>}
        <div className="liq-list">{rows.slice(0, n).map(t => <button className="liq-sigrow" key={t.id} onClick={() => onTrade(t)}>
          <i className={t.side > 0 ? 'long' : 'short'} aria-hidden="true" /><span><b>{shortOf(t.perp)}: {HOW_NAME[t.how].toLowerCase()}{t.how === 'me' && t.ghost?.end ? `, con lo stop ${R1(t.ghost.end.R)}` : ''}</b><small>{sideName(t.side)} {t.lev}x · {when(t.openedAt)} · {t.src === 'segnale' ? 'segnale' : 'idea mia'}{t.moved ? ` · stop a mano${t.widened ? ', allontanato' : ''}` : ''}{t.be ? ' · pareggio raggiunto' : ''}</small><small>{fmtPrice(t.entry)} → {fmtPrice(t.exit)} · massimo {fmtSigned(t.maxGain)}</small></span>
          <em className={resultOf(t) === 'pari' ? 'muted' : tone(t.pnl)}>{fmtSigned(t.pnl)}<small>{R1(t.R)}</small></em></button>)}</div>
        {rows.length > n && <button className="btn ghost" onClick={() => setN(n + 40)}>Mostra altri</button>}
      </>}
      {!run && <button className="btn ghost pv-reset" onClick={onReset}>Ricomincia da 2000</button>}
    </>
  )
}

export default function LiqProva({ view, symbol, onTitle, onPositions, reload }) {
  const [v, setV] = useState(null), [d0, setD] = useState(null), [err, setErr] = useState(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null)
  const [panel, setPanel] = useState(null) // { k: 'order'|'segnale'|'trade'|'reset', side, sig, t }
  const [plan, setPlan] = useState(null), [perr, setPerr] = useState(null), [quote, setQuote] = useState(null), [pend, setPend] = useState(null)
  const [run, setRun] = useState(null), [hist, setHist] = useState(null), [now, setNow] = useState([]) // now = trade della prova in corso, per il grafico
  const d = d0?.symbol === symbol ? d0 : null, name = shortOf(symbol), row = view.list.find(x => x.symbol === symbol), live = useLive()
  const sending = useRef(false), seq = useRef(0), list = v?.list || [], pos = list.find(t => t.perp === symbol) || null
  const px = (live.symbol === symbol ? live.price : null) ?? d?.price ?? row?.price ?? null
  const load1 = useCallback(() => { const n = ++seq.current; return get('/api/liq/prova').then(x => { if (n === seq.current && !sending.current) { setV(x); setErr(null) } }).catch(e => setErr(e.message)) }, [])
  const loadChart = useCallback(() => get(`/api/liq/chart?symbol=${symbol}`).then(setD).catch(e => setErr(e.message)), [symbol])
  // appena il prezzo supera il punto in cui lo stop si muove, si rilegge più volte al secondo: lo stop nuovo si vede subito
  const due = useStopDue(list.filter(t => !t.manual))
  const quotes = useQuotes([...list.map(t => t.perp), ...(panel?.k === 'order' ? [symbol] : [])])
  const gains = list.map(t => gainOf(t, quotes)), total = gains.includes(null) ? null : gains.reduce((a, x) => a + x, 0)
  const shape = list.map(t => `${t.perp}:${t.side}`).join()
  useEffect(() => { onPositions(list.map(t => ({ perp: t.perp, side: t.side }))) }, [shape])
  useEffect(() => { setPend(null); setQuote(null); setErr(null); setPanel(p => (p?.k === 'trade' ? p : null)) }, [symbol])
  useEffect(() => { load1(); const id = setInterval(() => { if (!document.hidden) load1() }, !list.length ? 15000 : due ? 600 : 2000); return () => clearInterval(id) }, [load1, !!list.length, due])
  useEffect(() => {
    loadChart(); const id = setInterval(() => { if (!document.hidden) loadChart() }, 20000)
    let t = feed.snapshot().bar?.t || 0, w = 0
    const off = feed.subscribe(s => { if (s.bar?.t > t) { if (t) { clearTimeout(w); w = setTimeout(loadChart, 4000) } t = s.bar.t } })
    const see = () => { if (!document.hidden) { load1(); loadChart() } }
    document.addEventListener('visibilitychange', see)
    return () => { clearInterval(id); clearTimeout(w); off(); document.removeEventListener('visibilitychange', see) }
  }, [loadChart, load1])
  useEffect(() => {
    if (!v) return
    let on = true
    const go = () => get(`/api/liq/prova/trades${run ? `?run=${run}` : ''}`).then(x => { if (on) { setHist(x); if (!run) setNow(x.trades) } }).catch(e => on && setErr(e.message))
    go(); const id = setInterval(() => { if (!document.hidden) go() }, 90000) // l'esito dei trade chiusi da me arriva dopo
    return () => { on = false; clearInterval(id) }
  }, [v?.run, v?.n, run])
  // stop e numeri d'entrata: si rileggono finché il pannello è aperto
  const ordering = panel?.k === 'order', sigId = panel?.sig?.id || null
  useEffect(() => {
    if (!ordering) { setPlan(null); return }
    let on = true
    const go = () => get(`/api/liq/prova/plan?symbol=${symbol}${sigId ? `&sig=${encodeURIComponent(sigId)}` : ''}`).then(x => { if (on && !sending.current) { setPlan(x); setPerr(null) } }).catch(e => on && setPerr(e.message))
    go(); const id = setInterval(go, 10000)
    return () => { on = false; clearInterval(id) }
  }, [ordering, sigId, symbol])
  useEffect(() => { if (!pos) setPend(null) }, [pos?.id])
  const done = c => { setMsg(`${shortOf(c.perp)}, ${HOW_NAME[c.how].toLowerCase()}: ${fmtSigned(c.pnl)} USDT finti, ${R1(c.R)}.`); setV(x => ({ ...x, list: x.list.filter(t => t.id !== c.id) })) }
  const put = p => setV(x => ({ ...x, list: x.list.some(t => t.id === p.id) ? x.list.map(t => (t.id === p.id ? { ...t, ...p } : t)) : [...x.list, p] }))
  // il prezzo in tempo reale tocca uno stop, su qualunque titolo: si dice subito e si chiede al server di verificare e chiudere. Decide lui, una volta sola
  const [hits, setHits] = useState({}), touch = useRef(new Map())
  const drop = id => { touch.current.delete(id); setHits(h => { const { [id]: _, ...o } = h; return o }) }
  useEffect(() => { for (const id of touch.current.keys()) if (!list.some(t => t.id === id && t.stop === touch.current.get(id).stop)) drop(id) }, [list.map(t => t.id + t.stop).join()])
  useTicks(list.map(t => t.perp), (s, p) => {
    const t = list.find(x => x.perp === s), now = Date.now()
    if (!t) return
    let h = touch.current.get(t.id)
    if (!h && t.side * (p - t.stop) <= 0) { h = { first: now, asked: 0, busy: false, stop: t.stop }; touch.current.set(t.id, h); setHits(x => ({ ...x, [t.id]: true })) }
    if (!h || h.busy || now - h.asked < 1000) return
    if (now - h.first > 15000) return drop(t.id) // tornato indietro e il server non lo conferma: resta aperta
    h.busy = true; h.asked = now
    post('/api/liq/prova/check', { id: t.id }).then(r => { if (r.closed) done(r.closed) }).catch(() => { /* già chiusa dal controllo, o rete: si rilegge */ }).finally(() => { h.busy = false; load1() })
  })

  const run1 = async (path, body, ok) => {
    if (sending.current) return // un doppio tocco non fa due volte
    sending.current = true; setBusy(true); setErr(null); setMsg(null)
    try { const r = await post(path, body); if (r.closed) done(r.closed); return await ok?.(r) } catch (e) { (ordering ? setPerr : setErr)(e.message) } finally { sending.current = false; setBusy(false); load1() }
  }
  const order = (side, sig = null) => { setPerr(null); setMsg(null); setPanel({ k: 'order', side, sig, n: Date.now() }) }
  const openIt = body => run1('/api/liq/prova/open', { symbol, ...body }, r => { if (r.changed) { setPlan(p => ({ ...p, stops: { ...p.stops, [body.side]: { ...p.stops[body.side], stop: r.stop } } })); setPerr('Lo stop è cambiato: guarda i numeri nuovi e riprova.') } else { setPanel(null); put(r.pos) } })
  const closeIt = t => run1('/api/liq/prova/close', { id: t.id })
  const mine = pos && pend !== null ? { ...pos, stop: pend } : null, bad = mine && (pos.side * (px - pend) <= 0 ? `Deve stare ${pos.side > 0 ? 'sotto' : 'sopra'} il prezzo` : pos.side * (pend - pos.liq) <= 0 ? 'Oltre la liquidazione' : null)
  const at = pos ? netAt(pos, pend ?? pos.stop) : 0, before = pos ? netAt(pos, pos.stop) : 0
  const onDrag = useCallback((id, p) => setPend(p), [])
  const levels = useMemo(() => { if (!d) return []; const z = d.zones.filter(x => !x.range); return [z.filter(x => x.side > 0 && x.hi > d.price).sort((a, b) => a.hi - b.hi)[0], z.filter(x => x.side < 0 && x.lo < d.price).sort((a, b) => b.lo - a.lo)[0]] }, [d])
  const act = useMemo(() => (d ? [...d.signals, ...d.warm].filter(x => !x.outcome).sort((a, b) => b.t - a.t) : []), [d])
  const all0 = useMemo(() => (d ? [...d.signals, ...d.warm] : []), [d])
  const sig = panel?.k === 'segnale' ? panel.sig : null, u = pos ? gainOf(pos, quotes) : null, mineTrades = useMemo(() => now.filter(t => t.perp === symbol), [now, symbol])
  // linee: ordine in preparazione, segnale guardato (con lo stop della posizione, che resta trascinabile) o posizione. In Prova il target è sempre un riferimento
  const stopName = pend !== null ? `${at < 0 ? 'Perdi' : 'Guadagni'} ${fmtUsd(Math.abs(at))}` : sig ? 'Stop' : pos ? `Stop ${pos.manual ? 'manuale' : 'automatico'}` : 'Stop'
  const target = pos?.sig ? pos.sig.target ?? all0.find(g => g.id === pos.sig.id)?.targets?.[0]?.p : null
  const tags = useMemo(() => lineTags({ sig, order: ordering ? quote : null, px, stopName, drag: !!pos, pos: pos && { side: pos.side, entry: pos.entry, stop: pend ?? pos.stop, be: pos.be, rise: pos.rise, liq: pos.liq, target, ref: true } }),
    [sig, ordering, quote, pos?.id, pos?.stop, pos?.rise, pend, stopName, target, Math.round(Math.log(px || 1) * 5000)])
  const fitKey = sig || ordering ? `p${panel.n}${ordering ? 'o' : ''}` : pos ? `t${pos.id}` : ''
  const goTitle = s => { setPanel(null); onTitle(s) }, all = <Positions list={list} q={quotes} hits={hits} symbol={symbol} busy={busy} onTitle={goTitle} onClose={closeIt} />
  const prova = { trades: mineTrades, on: panel?.t?.id, onTrade: t => setPanel({ k: 'trade', t }) }
  return (
    <div className="prova">
      <Head x={row || { symbol, name: d?.name, vol: d?.vol, shut: d?.shut }} price={d?.price ?? row?.price} />
      {v && <Money v={v} total={total} />}
      {err && <div className="warn bad" role="alert">{err}</div>}
      {msg && <p className="pv-msg" role="status">{msg}</p>}
      <div className="liq-stage"><Suspense fallback={<div className="chart"><div className="chart-tools" /><div className="chart-area" /></div>}><LiqChart key={symbol} data={d} sel={sig || panel?.sig} tags={tags} fitKey={fitKey} onDrag={onDrag} onSignal={g => setPanel({ k: 'segnale', sig: g, n: Date.now() })} levels={levels} prova={prova} lifted={!!panel && panel.k !== 'reset'} /></Suspense></div>
      {!v && !err && <div className="card empty">Carico il conto…</div>}
      {list.length > 1 && <><h2 className="section-title">Posizioni aperte</h2>{all}</>}
      {pos && <Position key={pos.id} v={v} t={pos} busy={busy} onMove={setPend} onAuto={() => run1('/api/liq/prova/auto', { id: pos.id }, r => r.pos && put(r.pos))} />}
      <h2 className="section-title">Segnali attivi</h2>
      {act.length ? <div className="liq-list">{act.map(x => <button className="liq-sigrow" key={x.id || `${x.t}${x.kind}${x.side}`} onClick={() => setPanel({ k: 'segnale', sig: x, n: Date.now() })}><i className={x.side > 0 ? 'long' : 'short'} aria-hidden="true" /><span><b>{KINDS[x.kind].label}</b><small>{sideName(x.side)}, voto {x.grade} · {when(x.at || x.t)}</small>{mutedText(x) && <small>{mutedText(x)}</small>}</span><em className="live">attivo</em></button>)}</div> : <p className="note">Nessun segnale attivo. Puoi entrare lo stesso con Long e Short.</p>}
      {d && row?.watch && <LiqNotices symbol={symbol} watch={row.watch} usa={row.usa} auto={view.auto?.mode} last={d.signals[0]?.id} reload={reload} />}
      {v && <History v={v} data={hist} run={run} setRun={r => { setHist(null); setRun(r) }} onTrade={t => setPanel({ k: 'trade', t })} onReset={() => setPanel({ k: 'reset' })} />}
      <div className="card"><PushPanel /></div>

      {v && <div className={`pv-dock ${pend !== null ? 'moving' : ''}`}>
        {pend !== null && pos ? <>
          <div className="pv-say" role="status"><b className={tone(at)}>{at < 0 ? 'Perdi' : 'Guadagni'} {fmtUsd(Math.abs(at))} USDT</b><small>{bad || <>Stop a {fmtPrice(pend)}, {R1(at / pos.risk)}.{at < before - 0.005 ? ` Più lontano: prima ${fmtSigned(before)}.` : ''}</>}</small></div>
          <button className="btn ghost" disabled={busy} onClick={() => setPend(null)}>Annulla</button><button className="btn pv-btn" disabled={busy || !!bad} onClick={() => run1('/api/liq/prova/move', { id: pos.id, stop: pend }, r => { setPend(null); if (r.pos) put(r.pos) })}>Sposta</button>
        </> : <>
          {pos && <div className="pv-say" role="status">{hits[pos.id] ? <><b className="down">Stop toccato</b><small>Il server verifica e chiude</small></> : <><b className={cap(u)}>{u === null ? '—' : fmtSigned(u)}</b><small>{name}{u === null ? '' : `, ${R1(u / pos.risk)}`}</small></>}</div>}
          {list.length > (pos ? 1 : 0) && <button className="btn ghost pv-all" onClick={() => setPanel({ k: 'open' })} aria-label={`Posizioni aperte: ${list.length}`}><b>{list.length} aperte</b><small className={cap(total)}>{total === null ? '—' : fmtSigned(total)}</small></button>}
          {pos ? <button className="btn pv-btn" disabled={busy} onClick={() => closeIt(pos)}>{busy ? 'Attendi…' : 'Chiudi ora'}</button> : <><button className="btn pv-long" onClick={() => order(1)}>Long</button><button className="btn pv-short" onClick={() => order(-1)}>Short</button></>}
        </>}
      </div>}

      {ordering && <Sheet see title="Apri in Prova" sub={panel.sig ? `${name}, da segnale: ${KINDS[panel.sig.kind].label}, voto ${panel.sig.grade}` : `${name}, idea mia`} onClose={() => (busy ? false : setPanel(null))}><Order name={name} live={quotes[symbol]} side={panel.side} setSide={s => setPanel(p => ({ ...p, side: s }))} sig={panel.sig} plan={plan} err={perr} busy={busy} onOpen={openIt} onQuote={setQuote} /></Sheet>}
      {panel?.k === 'segnale' && <Sheet see title={<>{KINDS[sig.kind].label} <span className={`pill ${sig.side > 0 ? 'long' : 'short'}`}>{sideName(sig.side)}</span></>} sub={`Voto ${sig.grade}, ${sig.outcome ? 'finito' : 'attivo'}, ${when(sig.at || sig.t)}`} onClose={() => setPanel(null)}>
        <SignalMini g={sig}>{!pos && <button className="btn pv-btn" onClick={() => order(sig.side, sig.id ? sig : null)}>Apri in Prova</button>}</SignalMini>
        <SignalInfo g={sig} minRR={view.settings.minRR} onGuide={null} />
        {pos ? <p className="note">Hai già una posizione su {name} nella Prova: una per titolo.</p> : <button className="btn pv-btn" onClick={() => order(sig.side, sig.id ? sig : null)}>Apri in Prova</button>}
      </Sheet>}
      {panel?.k === 'trade' && <Sheet see title={`${sideName(panel.t.side)} ${fmtSigned(panel.t.pnl)} USDT`} sub={`${shortOf(panel.t.perp)}, trade della Prova`} onClose={() => setPanel(null)}><Mini>{open => <><span><b className={tone(panel.t.pnl)}>{R1(panel.t.R)}</b><small>{HOW_NAME[panel.t.how].toLowerCase()}</small></span><button className="btn pv-btn" onClick={open}>Dettagli</button></>}</Mini><TradeInfo t={hist?.trades.find(x => x.id === panel.t.id) || panel.t} /></Sheet>}
      {panel?.k === 'open' && <Sheet see title="Posizioni aperte" sub={`Prova, ${list.length} di ${v.max} · saldo libero ${fmtUsd(v.free)}`} onClose={() => setPanel(null)}><Mini>{open => <><span><b className={cap(total)}>{total === null ? '—' : fmtSigned(total)} USDT</b><small>finti, {list.length} aperte</small></span><button className="btn pv-btn" onClick={open}>Vedi tutte</button></>}</Mini>{list.length ? all : <p className="note">Nessuna posizione aperta.</p>}</Sheet>}
      {panel?.k === 'reset' && <Sheet title="Ricomincia da 2000" onClose={() => (busy ? false : setPanel(null))}>
        <p className="body">Il saldo torna a 2000 USDT e lo storico riparte da zero. La prova di adesso resta archiviata e la ritrovi in «Quale prova».</p>
        {list.length > 0 && <div className="warn">Chiudi prima le posizioni aperte.</div>}{err && <div className="warn bad">{err}</div>}
        <div className="btns"><button className="btn ghost" disabled={busy} onClick={() => setPanel(null)}>Annulla</button><button className="btn pv-btn" disabled={busy || list.length > 0} onClick={() => run1('/api/liq/prova/reset', { confirm: true }, x => { setV(x); setRun(null); setPanel(null); setMsg('Prova nuova: si riparte da 2000 USDT.') })}>Ricomincia</button></div>
      </Sheet>}
    </div>
  )
}
