import { klines } from './bitunix.js'

const M1 = 60000
// candele chiuse da 1 minuto tra due orari, a pagine da 200 all'indietro
export async function minutes(perp, from, to) {
  let out = [], end = to
  while (end > from) {
    const page = (await klines(perp, '1m', 200, { endTime: end })).filter(b => b.t <= end && (!out.length || b.t < out[0].t))
    if (!page.length) break
    out = [...page, ...out]; end = page[0].t - 1
  }
  return out.filter(b => b.t >= from && b.t + M1 <= to)
}
