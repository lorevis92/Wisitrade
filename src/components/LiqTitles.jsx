// Titoli di Liquidità: passaggio rapido sopra il grafico (con segno su segnali attivi e posizioni aperte) e ricerca su tutto Bitunix.
import { useEffect, useMemo, useState } from 'react'
import Sheet from './Sheet.jsx'
import { get, post } from '../lib/api.js'
import { GROUPS, shortOf, volText } from '@shared/titles.js'

const SHOW = 12
// marks = { TITOLO: 1 | -1 } posizioni aperte (long o short)
export function TitleBar({ list, symbol, onPick, marks = {}, onSearch }) {
  const here = list.some(x => x.symbol === symbol) ? list : [{ symbol, act: 0, vol: null, extra: true }, ...list]
  // tanti titoli: restano sempre in vista quello aperto, le posizioni e i segnali; gli altri sono in «Tutti»
  const must = x => x.symbol === symbol || marks[x.symbol] || x.act > 0, keep = new Set([...here.filter(must), ...here.filter(x => !must(x))].slice(0, Math.max(SHOW, here.filter(x => x.symbol === symbol || marks[x.symbol]).length)))
  const shown = here.filter(x => keep.has(x)), more = here.length - shown.length
  return (
    <nav className="liq-titles" aria-label="Titoli">
      {shown.map(x => <button key={x.symbol} className={`${x.symbol === symbol ? 'on' : ''} ${marks[x.symbol] ? (marks[x.symbol] > 0 ? 'pos-long' : 'pos-short') : ''}`} aria-current={x.symbol === symbol || undefined} onClick={() => onPick(x.symbol)}
        aria-label={`${shortOf(x.symbol)}, scambi ${volText(x.vol)}${marks[x.symbol] ? `, posizione ${marks[x.symbol] > 0 ? 'long' : 'short'} aperta` : ''}${x.act ? ', segnale attivo' : ''}`}>
        <b className={shortOf(x.symbol).length > 7 ? 'long-name' : ''}>{shortOf(x.symbol)}{x.act > 0 && <i aria-hidden="true" />}</b><small>{marks[x.symbol] ? (marks[x.symbol] > 0 ? 'Long' : 'Short') : volText(x.vol)}</small></button>)}
      <button className="find" onClick={onSearch}><b>{more > 0 ? `+${more}` : 'Cerca'}</b><small>{more > 0 ? 'tutti' : 'titoli'}</small></button>
    </nav>
  )
}

export function TitleSearch({ view, symbol, onPick, onClose, reload }) {
  const [d, setD] = useState(null), [err, setErr] = useState(null), [q, setQ] = useState(''), [g, setG] = useState(''), [n, setN] = useState(40), [busy, setBusy] = useState(null)
  useEffect(() => { get('/api/liq/titles').then(setD).catch(e => setErr(e.message)) }, [])
  const mine = new Set(view.list.map(x => x.symbol)), w = q.trim().toLowerCase()
  const rows = useMemo(() => {
    if (!d) return []
    const l = d.titles.filter(([s, name, group]) => (g === 'mine' ? mine.has(s) : !g || group === g) && (!w || shortOf(s).toLowerCase().includes(w) || name.toLowerCase().includes(w)))
    return w ? l.sort((a, b) => shortOf(b[0]).toLowerCase().startsWith(w) - shortOf(a[0]).toLowerCase().startsWith(w) || b[3] - a[3]) : l
  }, [d, w, g, view.list])
  const flip = async s => { setBusy(s); setErr(null); try { await post('/api/liq/watch', { symbol: s, watch: mine.has(s) ? null : {} }); await reload() } catch (e) { setErr(e.message) } finally { setBusy(null) } }
  return (
    <Sheet title="Titoli" sub={`${view.list.length} seguiti, massimo ${view.max}`} onClose={onClose}>
      <label className="field"><span className="lab">Cerca su Bitunix</span><input value={q} onChange={e => { setQ(e.target.value); setN(40) }} placeholder="nome o sigla" autoComplete="off" spellCheck="false" /></label>
      <div className="chips" style={{ margin: '12px 0' }}>{[['', 'Tutti'], ['mine', 'Seguiti'], ...Object.entries(GROUPS)].map(([k, t]) => <button key={k} className={`chip ${g === k ? 'active' : ''}`} aria-pressed={g === k} onClick={() => { setG(k); setN(40) }}>{t}</button>)}</div>
      {err && <div className="warn bad" role="alert">{err}</div>}
      {!d && !err && <p className="note">Carico i titoli…</p>}
      {d && !rows.length && <p className="note">Nessun titolo trovato.</p>}
      <div className="liq-find">{rows.slice(0, n).map(([s, name, group, vol, api]) => <div key={s} className={s === symbol ? 'on' : ''}>
        <button className="go" onClick={() => onPick(s)}><b>{shortOf(s)}</b><small>{name || GROUPS[group]}{api ? '' : ' · solo avvisi e Prova'}</small></button>
        <span className="mono">{volText(vol)}<small>al giorno</small></span>
        <button className={`chip ${mine.has(s) ? 'active' : ''}`} aria-pressed={mine.has(s)} disabled={busy === s} onClick={() => flip(s)}>{mine.has(s) ? 'Seguito' : 'Segui'}</button>
      </div>)}</div>
      {rows.length > n && <button className="btn ghost" onClick={() => setN(n + 60)}>Mostra altri</button>}
      <p className="note">«Seguito» vuol dire che l'app cerca i segnali e ti avvisa. Gli altri li puoi guardare e provare lo stesso. Se togli un titolo restano i suoi segnali, ma perdi avvisi e disegni.</p>
    </Sheet>
  )
}
// filtro per gruppo e per titolo, negli storici
export function TitleFilter({ rows, of, group, title, onGroup, onTitle, groupOf }) {
  const titles = [...new Set(rows.map(of))].sort(), groups = Object.keys(GROUPS).filter(k => titles.some(t => groupOf(t) === k))
  if (titles.length < 2) return null
  return <div className="liq-filter"><div className="chips">{['', ...groups].map(k => <button key={k} className={`chip ${group === k ? 'active' : ''}`} aria-pressed={group === k} onClick={() => { onGroup(k); onTitle('') }}>{k ? GROUPS[k] : 'Tutti i gruppi'}</button>)}</div>
    <label className="field"><span className="lab">Titolo</span><select value={title} onChange={e => onTitle(e.target.value)}><option value="">Tutti</option>{titles.filter(t => !group || groupOf(t) === group).map(t => <option key={t} value={t}>{shortOf(t)}</option>)}</select></label></div>
}
