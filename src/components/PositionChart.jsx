// Grafico della giornata di una posizione del Reale (aperta o chiusa): candele da 1 minuto, entrata e uscita,
// apertura delle 9:30 e soglia del segnale, stop (iniziale, come si è spostato, finale), livello più vicino, liquidazione.
// Nel Reale anche prezzo del segnale e prezzo eseguito sull'exchange del conto, con slittamento e ritardo. Le posizioni aperte si
// aggiornano da sole. Solo lettura: non cambia niente nella logica della strategia.
import { useEffect, useMemo, useState } from 'react'
import { EXCHANGES } from '@shared/venues.js'
import ChartFrame, { LineKeys } from './ChartFrame.jsx'
import Sheet from './Sheet.jsx'
import { load as recall, save } from '../lib/store.js'
import { C } from '../lib/theme.js'
import { get, fmtPrice, fmtSigned } from '../lib/api.js'
import { exitLevel } from '@shared/opening.js'
import { dayFmt, hm } from './StrategyForm.jsx'

const REFRESH_MS = 20000
const hms = t => (t ? new Date(t).toLocaleTimeString('it-CH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—')
// slittamento per lato in %: negativo = peggio per te
const slipPct = (side, sig, fill, isExit) => (sig && fill ? (isExit ? side * (fill - sig) / sig : side * (sig - fill) / sig) * 100 : null)

// Stop nel tempo, ricostruito dalle candele con la regola dell'app (exitLevel): parte dallo stop iniziale e segue il prezzo migliore
function stopPath(p, s, bars, from, to) {
  const out = []
  let best = p.entry
  const init = p.entry - p.side * s.sl * p.unit
  for (const b of bars) {
    if (b.t < from || b.t > to) continue
    best = p.side > 0 ? Math.max(best, b.h) : Math.min(best, b.l)
    out.push({ t: b.t + 60000, v: exitLevel({ side: p.side, entry: p.entry, unit: p.unit, best, init_stop: init }, s) })
  }
  return { init, path: out }
}

// linee spente di base: si accendono dalle voci sotto il grafico (scelta ricordata sul dispositivo)
const DAY_OFF = ['open', 'thr', 'level', 'liq', 'half', 'sig']

export default function PositionChart({ id, onClose }) {
  const [off, setOff] = useState(() => recall('dayChartOff', DAY_OFF))
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)

  useEffect(() => {
    let alive = true, timer = null
    const load = () => get(`/api/strategy/day?id=${id}`).then(j => {
      if (!alive) return
      setData(j); setErr(null)
      if (j.position.status === 'open') timer = setTimeout(load, REFRESH_MS)
    }).catch(e => { if (alive) { setErr(e.message); timer = setTimeout(load, REFRESH_MS) } })
    load()
    return () => { alive = false; clearTimeout(timer) }
  }, [id])

  const p = data?.position, s = data?.settings, bars = data?.bars
  const open = p?.status === 'open'
  const px = open ? (data.price ?? bars?.at(-1)?.c ?? null) : null
  const thr = p ? p.open_price * (1 + (p.move_pct || 0) / 100) : null
  const ex = p?.exchange || {}, slip = ex.slip || {}, tm = ex.timing || {}
  // conto della posizione: live (Bitunix) o live:<exchange>
  const [pKind, pEx] = String(p?.mode || '').split(':')
  const exName = EXCHANGES[pEx || 'bitunix']?.name || 'Bitunix'
  const live = pKind === 'live'
  const half = p?.half_done && p.half_qty > 0 ? p.half_qty : 0
  const upnl = open && px ? p.side * (px - p.entry) * (p.qty - half) + (half ? p.side * (p.half_px - p.entry) * half : 0) : null
  const pnl = open ? upnl : p?.pnl
  const pct = p && pnl !== null && pnl !== undefined ? pnl / (p.entry * p.qty) * 100 : null
  // candela del segnale d'entrata (entry_bar); per le posizioni vecchie senza quel dato, l'ora d'apertura
  const entryAt = p ? (p.entry_bar ?? p.opened_at) : null
  const sp = p && s && bars?.length ? stopPath(p, s, bars, Math.floor(entryAt / 60000) * 60000, open ? Date.now() : p.closed_at) : null

  const side = p?.side > 0 ? C.long : C.short
  const items = useMemo(() => {
    if (!p || !s) return []
    const near = (x, y) => Math.abs(x - y) <= p.unit * 0.01
    const l = [
      ['entry', p.entry, C.ivory, 'Entrata'], !open && ['exit', p.exit, p.pnl >= 0 ? C.long : C.short, 'Uscita'],
      sp && ['stop', sp.init, C.short, 'Stop iniziale', true], sp && !near(p.init_stop, sp.init) && ['stopEnd', p.init_stop, C.warn, 'Stop finale', true],
      live && ex.sl && sp && !near(ex.sl, sp.init) && ['slx', ex.sl, '#FF8FA8', `Stop ${exName}`, true], ['open', p.open_price, C.muted, 'Apertura 9:30', true], ['thr', thr, C.slate, 'Soglia', true],
      p.level?.p && ['level', p.level.p, C.goldLight, p.level.t, true], p.liq_price > 0 && ['liq', p.liq_price, '#FF7A3D', 'Liquidazione'], p.half_done && p.half_px && ['half', p.half_px, C.gold, 'Metà chiusa', true],
      live && slip.sigIn && !near(slip.sigIn, p.entry) && !near(slip.sigIn, thr) && ['sig', slip.sigIn, C.mine, 'Segnale', true],
    ]
    return l.filter(x => x && x[1] > 0).map(([id, price, color, label, dash]) => ({ id, price, color, label, dash, text: fmtPrice(price) }))
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  const lines = useMemo(() => items.filter(l => !off.includes(l.id)), [items, off])
  const layer = useMemo(() => {
    if (!p || !bars?.length) return null
    const dots = [{ t: Math.floor(entryAt / 60000) * 60000, up: p.side < 0, color: side }]
    if (!open && p.closed_at) dots.push({ t: Math.floor(p.closed_at / 60000) * 60000, up: p.side > 0, color: p.pnl >= 0 ? C.long : C.short, hollow: true })
    return { dots, paths: sp?.path.length ? [{ color: C.warn, pts: sp.path }] : [] } // stop che segue il prezzo, ricostruito dalle candele
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  // dal quarto d'ora prima dell'entrata a mezz'ora dopo l'uscita (o fino all'ultima candela)
  const view = useMemo(() => (p ? { from: p.opened_at - 15 * 60000, to: open ? Infinity : p.closed_at + 30 * 60000 } : null), [data]) // eslint-disable-line react-hooks/exhaustive-deps
  const last = bars?.at(-1)?.c || 0

  const slIn = live ? slipPct(p.side, slip.sigIn, slip.fillIn, false) : null
  const slOut = live ? slipPct(p.side, slip.sigOut, slip.fillOut, true) : null
  const delay = tm.fillAt && tm.signalAt ? (tm.fillAt - tm.signalAt) / 1000 : null

  return (
    <Sheet wide onClose={onClose} title={<>{p?.symbol || '…'} {p && <span className={`pill ${p.side > 0 ? 'long' : 'short'}`}>{p.side > 0 ? 'Long' : 'Short'}</span>}</>}
      sub={p && `${dayFmt(p.day, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })} · Reale ${exName}${open ? ' · aperta' : ''}`}>
        {p && (
          <>
            <div className="pos-grid mono" style={{ marginTop: 10 }}>
              <span>entrata {hm(p.opened_at)}<br /><b>{fmtPrice(p.entry)}</b></span>
              {open ? <span>ora<br /><b>{fmtPrice(px)}</b></span> : <span>uscita {hm(p.closed_at)}<br /><b>{fmtPrice(p.exit)}</b></span>}
              <span>{open ? 'uscita a' : 'stop iniziale'}<br /><b>{fmtPrice(open && s ? exitLevel(p, s) : sp?.init ?? p.init_stop)}</b></span>
              <span>{open ? 'ora' : 'risultato'}<br /><b className={pnl >= 0 ? 'up' : 'down'}>{pnl !== null && pnl !== undefined ? `${fmtSigned(pnl)} (${fmtSigned(pct)}%)` : '—'}</b></span>
            </div>
            <div className="note">
              {open ? 'posizione aperta: si aggiorna ogni 20 secondi' : p.reason} · apertura 9:30 {fmtPrice(p.open_price)} · soglia {fmtPrice(thr)}
              {p.level ? ` · livello più vicino: ${p.level.t} ${fmtPrice(p.level.p)}` : ' · nessun livello davanti'} · margine {p.margin.toFixed(0)} USDT × {p.leverage}x
              {p.liq_price > 0 ? ` · liquidazione ${fmtPrice(p.liq_price)}` : ''}
            </div>
            {live && (
              <div className="pos-grid mono two">
                <span>segnale {tm.src ? `(${tm.src})` : ''}<br /><b>{hms(tm.signalAt)}</b><br />{fmtPrice(slip.sigIn)}{slip.sigPx && Math.abs(slip.sigPx - slip.sigIn) > 1e-9 ? ` · letto ${fmtPrice(slip.sigPx)}` : ''}</span>
                <span>eseguito su {exName}<br /><b>{hms(tm.fillAt)}</b><br />{fmtPrice(slip.fillIn)}</span>
                <span>slittamento entrata<br /><b className={slIn === null ? '' : slIn < 0 ? 'down' : 'up'}>{slIn === null ? '—' : `${fmtSigned(slIn, 3)}%`}</b><br />ritardo {delay === null ? '—' : `${delay.toFixed(1)} s`}</span>
                <span>uscita: livello → eseguito<br /><b>{open ? '—' : `${fmtPrice(slip.sigOut)} → ${slip.fillOut ? fmtPrice(slip.fillOut) : 'n.d.'}`}</b><br />{open ? `stop ${exName} ${fmtPrice(ex.sl)}` : slOut === null ? '' : <span className={slOut < 0 ? 'down' : 'up'}>{fmtSigned(slOut, 3)}%{slip.byExchange ? ` (stop di ${exName})` : ''}</span>}</span>
              </div>
            )}
            {live && (slip.fee !== null && slip.fee !== undefined) && <div className="note">commissioni vere di {exName} {Math.abs(slip.fee).toFixed(4)} USDT{slip.funding ? ` · funding ${slip.funding.toFixed(4)}` : ''} · slittamento: negativo = peggio per te</div>}
          </>
        )}
        <ChartFrame volume tip now={open} bars={bars} dec={last >= 100 ? 2 : last >= 1 ? 3 : 5} layer={layer} lines={lines} view={view} viewKey={id} label="Candele della giornata"
          empty={err && !data ? `Grafico non disponibile: ${err}` : data && !bars?.length ? 'Nessuna candela per questo giorno.' : null} />
        <LineKeys items={items} off={off} onToggle={k => setOff(o => { const n = o.includes(k) ? o.filter(x => x !== k) : [...o, k]; save('dayChartOff', n); return n })} />
        <p className="note">
          Candele da 1 minuto del perpetual {exName} ({data?.source && data.source !== 'archivio' ? `da ${data.source}` : 'dall\'archivio'}), dalle 9:00 alle 16:30 di New York, orari in ora locale.
          Pallino pieno = entrata, vuoto = uscita. La linea arancione è lo stop che segue il prezzo, ricostruito dalle candele con le regole attuali della pagina Reale.
        </p>
    </Sheet>
  )
}
