// Prezzi a richiesta per i titoli con una posizione aperta di Liquidità, quando il flusso è caduto. Solo dati pubblici.
// Pochi titoli: il book di ognuno, che è in tempo reale. Di più, o mentre lavora Apertura USA: una sola richiesta per tutti (ultimo prezzo,
// 1–3 secondi di ritardo), per non riempire la coda di Bitunix. Restituisce { TITOLO: { p, a, b } }; a e b (il book) solo nel primo caso.
import { bookNow, tickers } from './bitunix.js'
import { usaBusy } from './rate.js'

export const BOOKS = { free: 3, busy: 1 }
export async function pricesNow(perps) {
  const out = {}
  if (perps.length <= (await usaBusy() ? BOOKS.busy : BOOKS.free)) {
    const l = await Promise.allSettled(perps.map(bookNow))
    perps.forEach((p, i) => { if (l[i].value) out[p] = l[i].value })
    if (!Object.keys(out).length && perps.length) throw l[0].reason || new Error('book vuoto')
    return out
  }
  const t = await tickers(perps)
  for (const p of perps) if (t[p]?.last > 0) out[p] = { p: t[p].last }
  if (!Object.keys(out).length) throw new Error('prezzi non disponibili')
  return out
}
