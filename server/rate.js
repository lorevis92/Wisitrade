// Limite di richieste a Bitunix davvero comune tra tutte le funzioni in esecuzione, per la sezione Liquidità.
// Apertura USA ha la precedenza: le sue richieste non passano di qui e non aspettano mai (limite di sempre in server/bitunix.js).
// Liquidità prende un posto per ogni richiesta in wt_meta `liq:rate:<secondo>:<posto>` (chiave primaria: un posto è di uno solo):
//  - 5 posti al secondo se Apertura USA è ferma, 2 mentre lavora (controllo ogni minuto o controllo veloce in corso);
//  - i primi sono riservati a posizioni e ordini ('pos'): le candele della sorveglianza non li occupano mai.
import { AsyncLocalStorage } from 'node:async_hooks'
import { db, q, getMeta } from './db.js'

const als = new AsyncLocalStorage()
export const asLiq = (kind, fn) => als.run(kind, fn)
export const liqCall = () => als.getStore() || null
export const LIQ_MAX = { free: 5, busy: 2 }

export const R = {
  now: () => Date.now(), sleep: ms => new Promise(r => setTimeout(r, ms)),
  // true = posto preso, false = già di un altro; errore = database non raggiungibile
  take: async key => { const { error } = await db().from('wt_meta').insert({ key, value: 1 }); if (!error) return true; if (/duplicate/i.test(error.message)) return false; throw new Error(error.message) },
  clean: before => q(db().from('wt_meta').delete().like('key', 'liq:rate:%').lt('key', before)),
  busy: async () => { const [f, t] = await Promise.all([getMeta('fast:lock'), getMeta('lock:tick')]); return f?.until > Date.now() || (t?.at > 0 && Date.now() - t.at < 55000) },
}
export const cleanSlots = () => R.clean(`liq:rate:${Math.floor(R.now() / 1000) - 30}`).catch(() => {}) // a ogni giro del minuto
let seen = { at: 0, v: false }, n = 0
export async function usaBusy() {
  if (R.now() - seen.at > 1000) seen = { at: R.now(), v: await R.busy().catch(() => true) } // nel dubbio, precedenza ad Apertura USA
  return seen.v
}
export async function liqSlot(kind) {
  for (const end = R.now() + 30000; R.now() < end;) {
    const busy = await usaBusy(), max = busy ? LIQ_MAX.busy : LIQ_MAX.free, sec = Math.floor(R.now() / 1000)
    for (let i = kind === 'pos' ? 0 : busy ? 1 : 2; i < max; i++) {
      let ok
      try { ok = await R.take(`liq:rate:${sec}:${i}`) } catch { ok = true } // senza database resta il limite della singola funzione
      if (!ok) continue
      if (++n % 50 === 0) R.clean(`liq:rate:${sec - 30}`).catch(() => {})
      return
    }
    await R.sleep(1000 - (R.now() % 1000) + 5)
  }
  throw new Error('troppe richieste a Bitunix in questo momento')
}
