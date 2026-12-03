// Controllo ogni minuto (chiamato da cron-job.org) della strategia Apertura USA.
// Bitunix accetta ~10 richieste al secondo: bitunix.js ne fa al massimo 8. Si scaricano solo le candele da 1 minuto che
// servono alla strategia (posizioni aperte e titoli ancora in gioco nella finestra d'entrata).
// Più exchange: ogni exchange ha le sue candele (adattatori in server/exchanges/), scaricate in parallelo e solo per i titoli
// che servono a lui. Fuori orario: archivio, indice di attività e confronto serale.
import { ASSET_MAP } from '../shared/assets.js'
import { many } from './bitunix.js'
import { getMeta, setMeta } from './db.js'
import { nyInfo } from './session.js'
import { getPairs } from './pairs.js'
import { runStrategy, strategyNeeds, strategyOpenSymbols, repairLiveClosed, auditStops } from './strategy.js'
import { fillArchive, ARCHIVE_EXCHANGES } from './archive.js'
import { ensureIndex } from './mindex.js'
import { getLimits } from './limits.js'
import { presetLive } from './strategy.js'
import { recordSpreads } from './spreads.js'
import { isTradingDay } from '../shared/opening.js'
import { eveningCompare } from './compare.js'
import { fillSecs, SECS_EXCHANGES } from './secs.js'
import { adapter } from './exchanges/index.js'
import { EX_LIST, DEFAULT_EX } from '../shared/venues.js'

export async function tick() {
  const t0 = Date.now()
  // evita due controlli sovrapposti se uno dura più di un minuto
  const lock = await getMeta('lock:tick')
  if (lock && t0 - lock.at < 55000) return { skipped: 'controllo precedente ancora in corso' }
  await setMeta('lock:tick', { at: t0 })
  try {
    const info = nyInfo(t0)
    const perps = new Set((await getPairs()).map(p => p.symbol))
    const series = {}
    const errors = []
    const load = async jobs => {
      for (const r of await many(jobs)) {
        if (!r.bars) { errors.push(`${r.key} ${r.tf}: ${r.error}`); continue }
        ;(series[r.key] ||= {})[r.tf] = r.bars
      }
    }
    const job1m = sym => ({ key: sym, tf: '1m', symbol: ASSET_MAP[sym].perp, interval: '1m', limit: 120 })
    // candele della strategia per exchange: Bitunix in `series`, gli altri a parte
    const sx = { [DEFAULT_EX]: series }
    const loadEx = async (ex, syms) => {
      if (ex === DEFAULT_EX) return load(syms.map(job1m))
      const a = adapter(ex), dst = (sx[ex] ||= {})
      for (const r of await a.many(syms.map(sym => ({ key: sym, tf: '1m', symbol: a.perpOf(sym), interval: '1m', limit: 120 })).filter(j => j.symbol))) {
        if (!r.bars) { errors.push(`${ex} ${r.key} 1m: ${r.error}`); continue }
        ;(dst[r.key] ||= {})['1m'] = r.bars
      }
    }
    const loadAll = byEx => Promise.all(EX_LIST.filter(ex => byEx[ex]?.length).map(ex => loadEx(ex, byEx[ex])))
    const out = { ny: `${info.date} ${Math.floor(info.minutes / 60)}:${String(info.minutes % 60).padStart(2, '0')}` }

    // limiti degli exchange (leva massima, margine di mantenimento) aggiornati prima dell'apertura, non durante le entrate
    if (info.isWeekday && info.minutes >= 480 && info.minutes < 565) { await getLimits().catch(() => null); for (const ex of EX_LIST) if (ex !== DEFAULT_EX) await adapter(ex).limits().catch(() => null) }
    // Reale (ogni exchange acceso): margine isolato e leva impostati prima dell'apertura (9:05–9:28), sui titoli dove non hai posizioni
    if (info.isWeekday && info.minutes >= 545 && info.minutes <= 568) { try { out.preset = await presetLive(info, 15000) } catch (e) { errors.push(`preparazione Reale: ${e.message}`) } }

    // 1. strategia: prima le uscite (candele delle sole posizioni aperte), poi le entrate con i titoli che servono in questo minuto
    // titoli con il perpetual su Bitunix (gli altri exchange: l'adattatore dà il perpetual, se manca la serie resta vuota)
    const okBx = s => ASSET_MAP[s] && perps.has(ASSET_MAP[s].perp)
    const okFor = ex => (ex === DEFAULT_EX ? okBx : s => !!ASSET_MAP[s])
    const filt = byEx => Object.fromEntries(Object.entries(byEx || {}).map(([ex, l]) => [ex, (l || []).filter(okFor(ex))]))
    const count = byEx => Object.values(byEx).reduce((a, l) => a + l.length, 0)
    const tm = { start: t0 - Math.floor(t0 / 60000) * 60000 } // ms dall'inizio del minuto (ritardo di cron-job.org e avvio)
    let openBy = {}
    try { openBy = filt(await strategyOpenSymbols()) } catch (e) { errors.push(`posizioni aperte: ${e.message}`) }
    const openN = count(openBy)
    if (openN) {
      await loadAll(openBy)
      tm.exitKl = Date.now() - t0
      try { out.exits = await runStrategy(sx, info, { only: 'exits' }) } catch (e) { out.exits = { error: e.message } }
      tm.exits = Date.now() - t0
    }
    let needBy = {}
    try { needBy = filt(await strategyNeeds(info)) } catch (e) { errors.push(`titoli strategia: ${e.message}`) }
    await loadAll(Object.fromEntries(Object.entries(needBy).map(([ex, l]) => [ex, l.filter(s => !sx[ex]?.[s]?.['1m'])])))
    tm.entryKl = Date.now() - t0
    const need = needBy[DEFAULT_EX] || []
    out.strategySymbols = count(needBy)
    if (count(needBy) !== need.length) out.strategyByEx = Object.fromEntries(Object.entries(needBy).map(([ex, l]) => [ex, l.length]))
    try { out.strategy = await runStrategy(sx, info, { skipManage: openN > 0 }) } catch (e) { out.strategy = { error: e.message } }
    out.strategyMs = tm.strategy = Date.now() - t0
    // registro dei tempi del controllo ogni minuto all'apertura (9:25–10:30 New York), per capire i ritardi
    if (info.isWeekday && info.minutes >= 565 && info.minutes <= 630) {
      const k = `ticklog:${info.date}`
      await setMeta(k, [...((await getMeta(k)) || []), { min: info.minutes, ...tm, need: count(needBy), open: openN }].slice(-80)).catch(() => {})
    }
    // Reale: trade chiusi senza i dati veri dell'exchange → si riprovano (fuori dall'apertura)
    if (info.minutes > 610 && info.minutes % 5 === 0) await repairLiveClosed().catch(e => errors.push(`dati exchange: ${e.message}`))
    // Reale: storico degli stop di Bitunix dei trade chiusi (solo lettura, docs/stop-bitunix.md), senza posizioni aperte
    if (info.minutes > 615 && info.minutes % 5 === 2 && !openN) out.stopAudit = await auditStops({ max: 8 }).catch(e => ({ error: e.message }))

    // spread e profondità del libro ordini alle 9:30–9:35 (solo se resta tempo: al massimo fino a 48 s dall'inizio)
    if (isTradingDay(info.date, info.isWeekday)) {
      const left = 48000 - (Date.now() - t0)
      if (left > 2000) try { const r = await recordSpreads(info, perps, { maxMs: Math.min(9000, left) }); if (r) out.spreads = r } catch (e) { errors.push(`spread: ${e.message}`) }
    }
    if (errors.length) out.dataErrors = errors.slice(0, 5)
    // archivio per la Simulazione: solo lontano dall'orario della strategia (dopo le 16:35 o prima delle 7:50 di New York, e nel fine settimana)
    const quiet = !info.isWeekday || info.minutes >= 995 || info.minutes < 470
    if (quiet) {
      try {
        const left = 50000 - (Date.now() - t0)
        if (left > 15000) {
          const r = await fillArchive({ budgetMs: Math.min(30000, left - 5000), source: 'auto' })
          out.archive = r.busy ? { busy: true } : { saved: r.saved, remaining: r.remaining, ...(r.errors.length ? { errors: r.errors.slice(0, 2) } : {}) }
          // valori dell'indice di attività per i giorni appena archiviati
          const left2 = 50000 - (Date.now() - t0)
          if (!r.busy && left2 > 10000 && (r.saved > 0 || info.minutes % 30 === 0)) out.index = await ensureIndex({ budgetMs: left2 - 8000 }).catch(e => ({ error: e.message }))
          // confronto serale Reale · Simulazione (un giorno per giro, quando l'archivio ha le candele del giorno)
          const left3 = 50000 - (Date.now() - t0)
          if (!r.busy && left3 > 20000) out.compare = await eveningCompare(info, { budgetMs: left3 - 8000 }).then(x => (x?.modes ? { day: x.day, ms: x.ms } : x), e => ({ error: e.message }))
          // archivio degli altri exchange (Bitget): con il tempo che resta, dopo Bitunix e il confronto serale.
          // Il primo caricamento (tutto lo storico) va a pezzi e riprende da dove si è fermato.
          for (const ex of ARCHIVE_EXCHANGES.filter(x => x !== DEFAULT_EX)) {
            const left4 = 50000 - (Date.now() - t0)
            if (left4 < 15000) break
            const rx = await fillArchive({ budgetMs: Math.min(30000, left4 - 5000), source: 'auto', ex }).catch(e => ({ error: e.message, errors: [] }))
            out[`archive_${ex}`] = rx.busy ? { busy: true } : rx.error ? { error: rx.error } : { saved: rx.saved, remaining: rx.remaining, ...(rx.errors?.length ? { errors: rx.errors.slice(0, 2) } : {}) }
            const left5 = 50000 - (Date.now() - t0)
            if (!rx.busy && !rx.error && left5 > 10000 && (rx.saved > 0 || info.minutes % 30 === 0)) out[`index_${ex}`] = await ensureIndex({ budgetMs: left5 - 8000, ex }).catch(e => ({ error: e.message }))
          }
          // scambi al secondo dell'apertura (9:30–9:35) per l'ordine vero dei segnali nella Simulazione: prima che Bitget li cancelli
          for (const ex of SECS_EXCHANGES) {
            const left6 = 50000 - (Date.now() - t0)
            if (left6 < 12000) break
            out[`secs_${ex}`] = await fillSecs({ ex, budgetMs: Math.min(20000, left6 - 8000), today: info.date, minutes: info.minutes }).catch(e => ({ error: e.message }))
          }
        }
      } catch (e) { out.archive = { error: e.message } }
    }
    out.ms = Date.now() - t0
    await setMeta('last:tick', { at: t0, ms: out.ms, strategy: out.strategy, strategySymbols: out.strategySymbols, strategyMs: out.strategyMs })
    return out
  } finally {
    await setMeta('lock:tick', { at: 0 })
  }
}
