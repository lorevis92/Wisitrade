// Elenco dei perpetual aperti su Bitunix (con precisione e campo api = isApiSupported), salvato in wt_meta `pairs`
// e riletto una volta al giorno.
import { tradingPairs } from './bitunix.js'
import { getMeta, setMeta } from './db.js'

const DAY = 24 * 3600000

export async function getPairs() {
  const v = await getMeta('pairs')
  // (si rilegge subito anche se l'elenco salvato non ha ancora il campo api)
  if (v && Date.now() - v.at < DAY && (!v.list?.length || 'api' in v.list[0])) return v.list
  try {
    const list = await tradingPairs()
    await setMeta('pairs', { at: Date.now(), list })
    return list
  } catch { return v?.list || [] }
}
