// Segnale di vita dei controlli di Liquidità (Prova e Reale), separato dal giro: continua anche mentre il giro aspetta un prezzo, un posto nella
// coda delle richieste o il database, così nessun altro controllo parte al suo posto. Se il giro resta fermo oltre MAX_STUCK il segnale tace e
// un altro può sostituirlo. Scrive solo se il turno è ancora suo: non cancella mai chi ha preso il posto.
import { db, q } from './db.js'

export const MAX_STUCK = 45000
export const B = { every: (fn, ms) => { const id = setInterval(fn, ms); id.unref?.(); return () => clearInterval(id) } } // sostituibile nelle prove
export async function mine(key, id, value) {
  return !!(await q(db().from('wt_meta').update({ value: { ...value, id } }).eq('key', key).eq('value->>id', id).select('key')))?.length
}
export function heartbeat({ key, id, now, value }) {
  let turn = now(), busy = false
  const stop = B.every(async () => {
    if (busy || now() - turn > MAX_STUCK) return
    busy = true
    try { await mine(key, id, { ...value(), at: now() }) } catch { /* al prossimo battito */ } finally { busy = false }
  }, 2000)
  return { turn: () => { turn = now() }, stop }
}
