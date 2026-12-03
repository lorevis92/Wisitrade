// Dati al secondo dell'apertura per l'ordine vero dei segnali nella Simulazione (docs/reale-vs-simulazione.md).
// Bitget: ogni giorno, dagli scambi pubblici (fills-history, tenuti da Bitget ~90 giorni), le 9:30–9:35 di New York dei titoli
// scelti nel Reale Bitget, in forma compatta (shared/secs.js), in wt_meta `secs:bitget:<giorno>`; si recuperano anche i giorni
// passati ancora disponibili. Bitunix non ha uno storico pubblico degli scambi: si usa il registro del controllo veloce
// (wt_meta `fast:first:<giorno>`, già permanente). Solo dati: nessun effetto sul Reale.
import { db, q, getMeta, setMeta } from './db.js'
import { adapter } from './exchanges/index.js'
import { secsRecord, SECS_FROM, SECS_MIN } from '../shared/secs.js'
import { settingsFor, isTradingDay } from '../shared/opening.js'
import { addDays, nyTs, weekdayOf } from '../shared/time.js'
import { liveKey } from '../shared/venues.js'

export const SECS_EXCHANGES = ['bitget']
export const SECS_KEEP_DAYS = 85 // oltre, Bitget non ha più gli scambi
export const secsKey = (ex, day) => `secs:${ex}:${day}`

// titoli da registrare: quelli scelti nel Reale dell'exchange
async function symbolsOf(ex) {
  const m = liveKey(ex)
  const acc = await q(db().from('wt_accounts').select('settings').eq('mode', m).maybeSingle()).catch(() => null)
  return acc?.settings ? settingsFor(m, acc.settings).symbols : []
}

// Riempie i giorni mancanti, dal più vecchio ancora disponibile al più recente (oggi solo dopo le 9:36), entro budgetMs.
// days = giorni da fare (facoltativo, per i recuperi a mano). Restituisce { saved, remaining } o { busy }.
export async function fillSecs({ ex = 'bitget', budgetMs = 15000, now = Date.now(), today, minutes, days = null } = {}) {
  const t0 = Date.now()
  const a = adapter(ex)
  if (!a.fills) return { saved: 0, remaining: 0 }
  const syms = await symbolsOf(ex)
  if (!syms.length) return { saved: 0, remaining: 0 }
  let cand = days
  if (!cand) {
    cand = []
    for (let d = addDays(today, -SECS_KEEP_DAYS); d <= today; d = addDays(d, 1)) if (isTradingDay(d, weekdayOf(d)) && (d < today || minutes >= SECS_FROM + SECS_MIN + 1)) cand.push(d)
  }
  const have = await q(db().from('wt_meta').select('key, done:value->done').in('key', cand.map(d => secsKey(ex, d))))
  const done = new Set(have.filter(r => r.done === true).map(r => r.key))
  const todo = cand.filter(d => !done.has(secsKey(ex, d)))
  let saved = 0, completed = 0
  for (const day of todo) {
    if (Date.now() - t0 > budgetMs) break
    const key = secsKey(ex, day)
    const cur = (await getMeta(key)) || { syms: {} }
    const t = nyTs(day, SECS_FROM)
    const missing = syms.filter(x => !(x in cur.syms))
    let changed = false
    for (const sym of missing) {
      if (Date.now() - t0 > budgetMs) break
      const perp = a.perpOf(sym)
      if (!perp) { cur.syms[sym] = null; changed = true; continue }
      try {
        cur.syms[sym] = secsRecord(await a.fills(perp, t, t + SECS_MIN * 60000 - 1), t)
        changed = true
      } catch (e) {
        // titolo che Bitget non ha (più): niente da registrare; altri errori si riprovano al giro dopo
        if (/does not exist|40034/i.test(e.message)) { cur.syms[sym] = null; changed = true } else cur.err = String(e.message).slice(0, 120)
      }
    }
    cur.done = syms.every(x => x in cur.syms)
    cur.at = now
    if (changed || cur.done) { await setMeta(key, cur); saved++ }
    if (cur.done) completed++
  }
  return { saved, remaining: todo.length - completed }
}

// Dati per la Simulazione (opzione orderData di simulationSteps), giorno per giorno:
// { [giorno]: { src: 'scambi' | 'registro', syms: { titolo: registro } } }. Dagli scambi dove ci sono, altrimenti dal
// registro del controllo veloce del Reale dello stesso exchange; i giorni senza niente restano fuori (ordine della lista).
export async function loadOrderData(ex, from, to) {
  const out = {}
  if (SECS_EXCHANGES.includes(ex)) {
    const rows = await q(db().from('wt_meta').select('key, value').gte('key', secsKey(ex, from)).lte('key', secsKey(ex, to)).like('key', `secs:${ex}:%`)).catch(() => [])
    for (const r of rows) {
      const syms = Object.fromEntries(Object.entries(r.value?.syms || {}).filter(([, v]) => v))
      if (Object.keys(syms).length) out[r.key.slice(-10)] = { src: 'scambi', syms }
    }
  }
  const m = liveKey(ex)
  const rows = await q(db().from('wt_meta').select('key, value').gte('key', `fast:first:${from}`).lte('key', `fast:first:${to}`).like('key', 'fast:first:%')).catch(() => [])
  for (const r of rows) {
    const day = r.key.slice(-10)
    if (out[day]) continue
    const f = r.value?.[m] || {}
    const syms = Object.fromEntries(Object.entries(f).filter(([, v]) => v?.at && v.side).map(([sym, v]) => [sym, { at: v.at, side: v.side }]))
    if (Object.keys(syms).length) out[day] = { src: 'registro', syms }
  }
  return out
}
