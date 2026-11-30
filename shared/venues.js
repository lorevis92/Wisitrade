// Exchange su cui opera la strategia Apertura USA nel Reale. Ogni exchange è un conto a sé.
// Chiave del conto (colonna `mode` di wt_accounts e wt_positions, e chiavi di wt_meta come capital:<chiave>, claim:<chiave>:…):
//  - Bitunix (il primo exchange): 'live', come prima, così i dati esistenti restano la sezione Bitunix;
//  - gli altri: 'live:<exchange>', per esempio 'live:bitget'.
// Solo le chiavi di ACCOUNT_KEYS sono conti della strategia: righe con altre chiavi nel database (la vecchia Prova, 'paper' e
// 'paper:bitget') non vengono mai lette né eseguite.
// Per aggiungere un exchange: una voce qui, un adattatore in server/exchanges/ e la riga di wt_accounts (supabase/schema.sql).
export const EXCHANGES = {
  bitunix: { id: 'bitunix', name: 'Bitunix' },
  bitget: { id: 'bitget', name: 'Bitget' },
}
export const EX_LIST = Object.keys(EXCHANGES)
export const DEFAULT_EX = 'bitunix'
export const KINDS = ['live']

export const isEx = ex => EX_LIST.includes(ex)
export const acctKey = (kind, ex = DEFAULT_EX) => (ex === DEFAULT_EX ? kind : `${kind}:${ex}`)
export const kindOf = key => String(key || '').split(':')[0]
export const exOf = key => String(key || '').split(':')[1] || DEFAULT_EX
export const isLive = key => kindOf(key) === 'live'
export const exName = ex => EXCHANGES[ex]?.name || ex
// conto del Reale di un exchange: 'live' (Bitunix), 'live:bitget'
export const liveKey = (ex = DEFAULT_EX) => acctKey('live', ex)
// "Reale Bitunix", "Reale Bitget"
export const acctName = key => `Reale ${exName(exOf(key))}`
export const ACCOUNT_KEYS = EX_LIST.flatMap(ex => KINDS.map(k => acctKey(k, ex)))
// è un conto della strategia? (le righe della vecchia Prova restano nel database ma non contano)
export const isAccount = key => ACCOUNT_KEYS.includes(key)
// suffisso per le chiavi di wt_meta per exchange (Bitunix senza suffisso: chiavi di prima)
export const exSuffix = ex => (ex === DEFAULT_EX ? '' : `:${ex}`)
// giorno della preparazione in wt_prep: ogni exchange ha la sua (livelli e volatilità dalle sue candele)
export const prepDay = (ex, day) => (ex === DEFAULT_EX ? day : `${day}@${ex}`)
// indirizzo della pagina della strategia per un conto
export const acctUrl = key => `/strategia?mode=live&ex=${exOf(key)}`
