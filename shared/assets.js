import { UNIVERSE } from './universe.js'

// Titoli della strategia Apertura USA con nome e perpetual su Bitunix (gli altri exchange danno il loro perpetual negli
// adattatori di server/exchanges/). Oltre ai titoli: QQQ e SPY (mercato) e BTC, che servono all'Analisi della Simulazione.
const ORIGINAL = [
  ['QQQ', 'Nasdaq 100'], ['SPY', 'S&P 500'],
  ['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['GOOGL', 'Alphabet'], ['AMZN', 'Amazon'],
  ['NFLX', 'Netflix'], ['NVDA', 'Nvidia'], ['META', 'Meta'], ['TSLA', 'Tesla'],
  ['AMD', 'AMD'], ['AVGO', 'Broadcom'], ['ORCL', 'Oracle'], ['CRM', 'Salesforce'],
  ['ADBE', 'Adobe'], ['INTC', 'Intel'], ['PLTR', 'Palantir'], ['COIN', 'Coinbase'],
  ['MSTR', 'Strategy'], ['HOOD', 'Robinhood'], ['UBER', 'Uber'], ['SHOP', 'Shopify'],
  ['PYPL', 'PayPal'], ['BABA', 'Alibaba'], ['JPM', 'JPMorgan'], ['V', 'Visa'],
  ['MA', 'Mastercard'], ['DIS', 'Disney'], ['WMT', 'Walmart'], ['COST', 'Costco'],
  ['MCD', "McDonald's"], ['BA', 'Boeing'], ['LLY', 'Eli Lilly'], ['UNH', 'UnitedHealth'],
  ['ARM', 'Arm'], ['MU', 'Micron'],
  ['BTC', 'Bitcoin'],
]
const known = new Set(ORIGINAL.map(([s]) => s))
const ALL = [...ORIGINAL, ...UNIVERSE.filter(u => !known.has(u.s)).map(u => [u.s, u.name])]

// { SIMBOLO: { symbol, name, perp } }
export const ASSET_MAP = Object.fromEntries(ALL.map(([symbol, name]) => [symbol, { symbol, name, perp: `${symbol}USDT` }]))
