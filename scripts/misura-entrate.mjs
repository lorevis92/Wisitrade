// Misura dei tempi e del costo d'entrata del controllo veloce, prima e dopo gli ordini in parallelo (docs/entrata-parallela.md).
// Solo letture dal database. Scrive (o aggiorna) la sezione tra i segni <!-- misura:inizio --> e <!-- misura:fine --> in fondo
// a docs/slittamento-entrata.md, senza toccare il resto del documento.
// Uso: SUPABASE_URL=https://<progetto>.supabase.co node scripts/misura-entrate.mjs [--dal AAAA-MM-GG] [--stampa]
//   --dal    primo giorno con gli ordini in parallelo (predefinito: PARALLEL_FROM)
//   --stampa solo a schermo, senza scrivere il documento
import fs from 'node:fs'
for (const l of (fs.existsSync('.env.local') ? fs.readFileSync('.env.local', 'utf8') : '').split(/\r?\n/)) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
}
const { db, q } = await import('../server/db.js')
const { ACCOUNT_KEYS, exOf } = await import('../shared/venues.js')

export const PARALLEL_FROM = '2026-12-02'
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null }
const FROM = arg('--dal') || PARALLEL_FROM
const DOC = 'docs/slittamento-entrata.md', A = '<!-- misura:inizio -->', B = '<!-- misura:fine -->'

const pos = await q(db().from('wt_positions').select('id, mode, day, symbol, side, exchange').in('mode', ACCOUNT_KEYS).order('day', { ascending: true }))
const days = [...new Set(pos.map(p => p.day))]
const metaOf = async prefix => {
  const rows = await q(db().from('wt_meta').select('key, value').like('key', `${prefix}%`))
  return Object.fromEntries(rows.map(r => [r.key.slice(prefix.length), r.value]))
}
const firsts = await metaOf('fast:first:'), runs = await metaOf('fast:runs:')

const num = x => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const rows = []
for (const p of pos) {
  const sl = p.exchange?.slip, tm = p.exchange?.timing
  if (!(sl?.sigIn > 0 && sl?.fillIn > 0) || tm?.src !== 'veloce') continue
  const pct = (a, b) => (a > 0 && b > 0 ? p.side * (b - a) / sl.sigIn * 100 : null)
  // lettura precedente: registrata nell'entrata (dal 2/12) o, prima, dal registro delle soglie se riguarda la stessa lettura
  let prevAt = num(tm.prevAt)
  if (prevAt === null) { const f = firsts[p.day]?.[p.mode]?.[p.symbol]; if (f?.before && Math.abs(f.at - tm.signalAt) < 1500) prevAt = f.before.at }
  rows.push({
    ex: exOf(p.mode), after: p.day >= FROM, day: p.day,
    cost: pct(sl.sigIn, sl.fillIn), jump: pct(sl.sigIn, sl.sigPx), exec: pct(sl.sigPx, sl.fillIn),
    win: prevAt !== null && tm.signalAt ? (tm.signalAt - prevAt) / 1000 : null,
    toOrder: tm.orderAt && tm.signalAt ? (tm.orderAt - tm.signalAt) / 1000 : null,
    toFill: tm.fillAt && tm.orderAt ? (tm.fillAt - tm.orderAt) / 1000 : null,
    inflight: num(tm.inflight),
  })
}
const vals = (R, k) => R.map(r => r[k]).filter(x => x !== null)
const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const med = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const f = (x, d = 2, u = '') => (x === null ? '—' : `${x.toFixed(d).replace('.', ',').replace('-', '−')}${u}`)
const both = (R, k, d, u) => { const a = vals(R, k); return a.length ? `${f(mean(a), d, u)} · ${f(med(a), d, u)}` : '—' }

// intervalli tra due letture durante la finestra d'entrata (registrati da ogni chiamata del controllo veloce dal 2/12)
const gapRows = []
for (const [day, list] of Object.entries(runs)) for (const r of list || []) if (r?.gaps) gapRows.push({ day, ...r.gaps })

const out = []
out.push(A, '', '## Misura dopo gli ordini in parallelo', '')
out.push(`Aggiornata il ${new Date().toISOString().slice(0, 10)} con \`node scripts/misura-entrate.mjs\` (docs/entrata-parallela.md). «Prima» = giorni fino al ${FROM} escluso, «dopo» = dal ${FROM}. Solo entrate del controllo veloce. Valori: media · mediana.`, '')
out.push('| Exchange | Periodo | Giorni | Entrate | Costo dalla soglia | Soglia → letto | Letto → eseguito | Lettura precedente → lettura (s) | Lettura → invio (s) | Invio → riempimento (s) | Ordini già in volo |')
out.push('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for (const ex of ['bitunix', 'bitget']) for (const after of [false, true]) {
  const R = rows.filter(r => r.ex === ex && r.after === after)
  const nd = new Set(R.map(r => r.day)).size
  out.push(`| ${ex === 'bitget' ? 'Bitget' : 'Bitunix'} | ${after ? 'dopo' : 'prima'} | ${nd} | ${R.length}${R.length && R.length < 20 ? ' ⚠' : ''} | ${both(R, 'cost', 3, '%')} | ${both(R, 'jump', 3, '%')} | ${both(R, 'exec', 3, '%')} | ${both(R, 'win', 2)} | ${both(R, 'toOrder', 2)} | ${both(R, 'toFill', 2)} | ${both(R, 'inflight', 1)} |`)
}
out.push('', '⚠ = meno di 20 entrate: troppo poche per confrontare.', '')
out.push('**Intervallo tra due letture dei prezzi nella finestra d\'entrata** (ogni chiamata del controllo veloce, dal 2/12):', '')
if (gapRows.length) {
  out.push('| Giorno | Letture | Mediana (ms) | 90° percentile (ms) | Massimo (ms) | Oltre 2 s | Oltre 5 s |', '|---|---:|---:|---:|---:|---:|---:|')
  for (const g of gapRows.sort((a, b) => (a.day < b.day ? -1 : 1))) out.push(`| ${g.day} | ${g.n} | ${g.p50} | ${g.p90} | ${g.max} | ${g.over2s} | ${g.over5s} |`)
} else out.push('Ancora nessuna chiamata registrata con gli ordini in parallelo. Prima: mediana 1,09 s su Bitunix e 5,33 s su Bitget al momento del segnale (sezione 1).')
out.push('', B)
const text = out.join('\n')
if (process.argv.includes('--stampa')) { console.log(text); process.exit(0) }
let doc = fs.readFileSync(DOC, 'utf8')
const i = doc.indexOf(A), j = doc.indexOf(B)
doc = i >= 0 && j > i ? doc.slice(0, i) + text + doc.slice(j + B.length) : doc.replace(/\s*$/, '\n\n') + text + '\n'
fs.writeFileSync(DOC, doc)
console.log(`${DOC} aggiornato: ${rows.length} entrate (${days.length} giorni), ${gapRows.length} chiamate con gli intervalli`)
process.exit(0)
