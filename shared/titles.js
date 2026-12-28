// Titoli della sezione Liquidità: gruppi (crypto, oro, azioni, altro), nomi, elenco consigliato e orario della borsa USA.
// Bitunix non dice di che tipo è una coppia: le azioni sono quelle di shared/assets.js più gli elenchi qui sotto; tutto il resto è crypto.
import { ASSET_MAP } from './assets.js'
import { isTradingDay, closeMinute } from './opening.js'
import { ny, weekdayOf } from './time.js'

export const GROUPS = { crypto: 'Crypto', oro: 'Oro', azioni: 'Azioni', altro: 'Altro' }
// Elenco iniziale: le 3 crypto maggiori, l'oro e le azioni più scambiate su Bitunix (media di 14 giorni al 28/12/2026) che accettano ordini
// via API. Senza ETF a leva. TSLA c'è perché Lorenzo la seguiva già.
export const STARTERS = ['BTC', 'ETH', 'SOL', 'XAU', 'SNDK', 'NVDA', 'MSTR', 'MU', 'QQQ', 'TSLA'].map(x => `${x}USDT`)
const set = s => new Set(s.trim().split(/\s+/))
const GOLD = set('XAU XAUT PAXG'), OTHER = set('XAG XPT XPD COPPER CL BZ NATGAS')
const USA = set('RBLX FTNT IVV JD DAMD ANDD ANUU NVD AMDL JNJ NIO CCJ ETN IBIT SOXX ARTY IGV FRHC NU EWZS OXY SMR AMGN MELI PFE ABBV EIDO EQT STM BAC CEG IBKR RDW SNPS')
// borse asiatiche e società non ancora quotate: azioni, ma senza l'orario di New York
const ABROAD = set('TSMC MEDIATEK ASE FOXCONN BYD UNITREE MOONSHOT CXMT XIAOMI SHEIN KODEX200 NAVER LGE HANMI SAMSUNGEM ZHONGJI CSOPHLS2L CSOPSX2L KUAISHOU MEITUAN POPMART TENCENT ZHIPU MINIMAX HYUNDAI SAMSUNG SKHYNIX ANTHROPIC OPENAI OURA')
const NAMES = { ETH: 'Ethereum', SOL: 'Solana', XRP: 'XRP', DOGE: 'Dogecoin', BNB: 'BNB', XAU: 'Oro', XAUT: 'Oro, Tether Gold', PAXG: 'Oro, Pax Gold', XAG: 'Argento', XPT: 'Platino', XPD: 'Palladio', COPPER: 'Rame', CL: 'Petrolio WTI', BZ: 'Petrolio Brent', NATGAS: 'Gas naturale' }

export const shortOf = perp => perp.replace(/USD[TC]$/, '')
export const nameOf = perp => { const s = shortOf(perp); return ASSET_MAP[s]?.name || NAMES[s] || '' }
export const isUsa = perp => { const s = shortOf(perp); return s !== 'BTC' && (!!ASSET_MAP[s] || USA.has(s)) }
export const groupOf = perp => { const s = shortOf(perp); return GOLD.has(s) ? 'oro' : OTHER.has(s) ? 'altro' : isUsa(perp) || ABROAD.has(s) ? 'azioni' : 'crypto' }
// borsa USA aperta: 9:30–16:00 di New York nei giorni di borsa (13:00 nelle mezze giornate)
export function usaOpen(t = Date.now()) { const x = ny(t); return isTradingDay(x.date, weekdayOf(x.date)) && x.min >= 570 && x.min < closeMinute(x.date) }
// azione USA a borsa chiusa: pochi scambi, segnali registrati ma senza notifica (se non la si accende)
export const isShut = (perp, t = Date.now()) => isUsa(perp) && !usaOpen(t)
// scambi di 24 ore in USDT, in breve
export const volText = v => (!(v > 0) ? '—' : v >= 1e9 ? `${(v / 1e9).toFixed(1).replace('.', ',')} mld` : v >= 1e7 ? `${Math.round(v / 1e6)} mln` : v >= 1e5 ? `${(v / 1e6).toFixed(1).replace('.', ',')} mln` : `${Math.max(1, Math.round(v / 1e3))} mila`)
