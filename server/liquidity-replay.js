// Storico di Liquidità: ogni segnale rivisto con candele da 1 minuto di Bitunix (le più fini disponibili), con l'uscita attuale
// (stop o target), «Pareggio e segui» e la versione stretta. Risultati in wt_meta `liq:x:<id>`: { k, at, b, n, s, done }.
// k = valori delle Regole usati: se cambiano, si ricalcola. Regole in shared/liquidity.js (replaySignal). Nessun ordine.
import { klines } from './bitunix.js'
import { db, q, setMeta } from './db.js'
import { getLiqSettings, exitSlip } from './liquidity-orders.js'
import { replaySignal, exitOf, tightOf, OUTCOME_MAX } from '../shared/liquidity.js'

const M1 = 60000, BEFORE = 80 * M1
const all = async (prefix, limit) => (await q(db().from('wt_meta').select('key, value').like('key', `${prefix}%`).order('key', { ascending: false }).limit(limit))).filter(r => r.value)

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
export async function replaySignals({ budgetMs = 20000, limit = 400 } = {}) {
  const t0 = Date.now(), [sigs, xs, s, slip] = await Promise.all([all('liq:sig:', limit), all('liq:x:', limit * 2), getLiqSettings(), exitSlip()])
  const cfg = { exit: exitOf(s), tight: tightOf(s), slip }, k = JSON.stringify([cfg.exit, cfg.tight]), have = new Map(xs.map(r => [r.key.slice(6), r.value]))
  const bySym = {}
  for (const { value: g } of sigs) { const x = have.get(g.id); if (g.targets?.length && !(x?.k === k && x.done)) (bySym[g.symbol] ||= []).push([g, x?.k === k ? x : null]) }
  const out = { todo: Object.values(bySym).flat().length, done: 0, errors: [] }
  for (const [perp, list] of Object.entries(bySym)) {
    if (Date.now() - t0 > budgetMs) break
    try {
      // segnali vicini insieme: ogni candela si scarica una volta
      list.sort((a, b) => a[0].at - b[0].at)
      const now = Date.now(), from = Math.min(...list.map(([g, x]) => Math.max(x?.at || 0, g.at))) - BEFORE, to = Math.min(now, Math.max(...list.map(([g]) => g.at)) + OUTCOME_MAX + 2 * M1)
      const bars = await minutes(perp, from, to)
      for (const [g, prev] of list) {
        const x = { ...replaySignal(g, bars.filter(b => b.t >= Math.max(prev?.at || 0, g.at) - BEFORE), cfg, prev), k }
        await setMeta(`liq:x:${g.id}`, x)
        if (x.done) out.done++
      }
    } catch (e) { out.errors.push(`${perp}: ${e.message}`) }
  }
  return out
}
// per la pagina: esito compatto per segnale. be = pareggio raggiunto prima dello stop; amb = caso dubbio contato al peggio
export async function replayMap() {
  const out = {}
  for (let i = 0; i < 5; i++) {
    const rows = await q(db().from('wt_meta').select('key, value').like('key', 'liq:x:%').order('key', { ascending: false }).range(i * 1000, i * 1000 + 999))
    for (const { key, value: x } of rows) if (x) out[key.slice(6)] = { b: x.b.R, n: x.n.R, s: x.s.R, be: x.n.on ? true : x.n.R === null ? null : false, amb: !!(x.b.amb || x.n.amb), ambS: !!x.s.amb, how: x.n.how || null }
    if (rows.length < 1000) break
  }
  return out
}
