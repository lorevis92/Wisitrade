// Sezione Liquidità: riconoscimento di range, livelli e comportamenti (regole in docs/liquidita.md).
// Codice comune a server e pagina, senza chiamate esterne. Si usano solo candele CHIUSE { t, o, h, l, c, v }.
// Il motore va avanti una candela alla volta con uno stato che si salva: quello che ha già deciso non cambia più dopo
// (niente range o segnali ridisegnati con il senno di poi). Nessun dato futuro.
import { ny } from './time.js'

export const TF_MS = { '5m': 300000, '15m': 900000, '1h': 3600000, '4h': 14400000 }
// La sezione lavora solo a 5 minuti, su tutti i titoli di Bitunix; i segnali a 15 minuti restano salvati, fuori da elenchi e statistiche. LIQ_PERP = titolo di partenza
export const LIQ_PERP = 'BTCUSDT', LIQ_TF = '5m'
export const inScope = g => !!g?.symbol && (g.tf || LIQ_TF) === LIQ_TF
export const KINDS = {
  sweep: { label: 'Sweep con rifiuto', truth: 'falsa', what: 'ha bucato il livello, ha richiuso dentro e la candela dopo ha confermato' },
  falso: { label: 'Falso breakout', truth: 'falsa', what: 'è uscito dal range, è rientrato entro due candele e ha confermato' },
  breakout: { label: 'Breakout accettato', truth: 'vera', what: 'ha chiuso oltre il livello e la candela dopo è rimasta fuori nella stessa direzione' },
  retest: { label: 'Retest che tiene', truth: 'vera', what: 'è tornato sul livello rotto, che ha tenuto, ed è ripartito' },
  bilaterale: { label: 'Sweep bilaterale', truth: 'vera', what: 'ha preso gli stop da tutti e due i lati, poi una direzione è stata accettata' },
}
export const KIND_LIST = Object.keys(KINDS)
export const GRADES = ['A', 'B', 'C']
export const gradeAtLeast = (g, min) => GRADES.indexOf(g) >= 0 && GRADES.indexOf(g) <= GRADES.indexOf(min || 'C')
export const ADVICE = { long: 'Valuta long', short: 'Valuta short', retest: 'Aspetta il retest', fuori: 'Meglio stare fuori' }

// Costi: commissione a mercato di Bitunix per lato e uno slittamento prudente per lato, in % del valore
export const FEE = 0.06, SLIP = 0.01
export const COST_PCT = 2 * (FEE + SLIP)
export const NARROW_X = 4 // range "stretto" se alto meno di 4 volte i costi di andata e ritorno

// Uscita «Pareggio e segui»: valori in % del prezzo (trailAtr = volte l'ATR; con minima e massima uguali la distanza è fissa e l'ATR non conta). Quelli con la s iniziale sono l'uscita stretta, solo per confronto nello storico.
export const EXIT_DEFAULTS = { beMargin: 0.1, trailAtr: 1.5, trailMin: 0.2, trailMax: 0.2, trailTight: 0.15, stopStep: 0.02 }
export const TIGHT_DEFAULTS = { sMargin: 0.03, sAtr: 1, sMin: 0.1, sMax: 0.25 }
// Automatico: autoPerps null = tutti i titoli seguiti; autoAway = quanto può essersi spostato il prezzo, in % della distanza dello stop
export const AUTO_DEFAULTS = { autoPerps: null, autoKinds: ['sweep', 'falso', 'breakout', 'retest', 'bilaterale'], autoGrade: 'B', autoGood: true, autoLev: 7, autoMax: 2, autoLate: 2, autoAway: 25 }
export const LIQ_DEFAULTS = { capital: 2000, riskPct: 0.4, dayLossPct: 2, pauseMin: 20, minRR: 1.5, dayBlock: false, leverage: 7, exitOn: true, pvMax: 5, ...EXIT_DEFAULTS, ...TIGHT_DEFAULTS, ...AUTO_DEFAULTS }
const LIMITS = {
  capital: [10, 1e7], riskPct: [0.05, 10], dayLossPct: [0.1, 50], pauseMin: [0, 600], minRR: [0.1, 10], leverage: [1, 200], pvMax: [1, 10],
  beMargin: [0, 5], trailAtr: [0.1, 20], trailMin: [0.02, 10], trailMax: [0.02, 10], trailTight: [0.02, 10], stopStep: [0.01, 1], sMargin: [0, 5], sAtr: [0.1, 20], sMin: [0.02, 10], sMax: [0.02, 10], autoLev: [1, 200], autoMax: [1, 20], autoLate: [0.5, 10], autoAway: [1, 100],
}
export function cleanLiqSettings(x = {}) {
  const out = { ...LIQ_DEFAULTS, dayBlock: x?.dayBlock === true, exitOn: x?.exitOn !== false }
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) { const v = +x?.[k]; if (x?.[k] !== null && x?.[k] !== '' && Number.isFinite(v) && v >= lo && v <= hi) out[k] = v }
  for (const k of ['leverage', 'autoLev', 'autoMax', 'pvMax']) out[k] = Math.round(out[k])
  if (Array.isArray(x?.autoPerps)) out.autoPerps = [...new Set(x.autoPerps.filter(p => /^[A-Z0-9]{2,24}$/.test(p)))].slice(0, 100)
  if (Array.isArray(x?.autoKinds)) out.autoKinds = AUTO_DEFAULTS.autoKinds.filter(k => x.autoKinds.includes(k))
  if (['A', 'B', 'C'].includes(x?.autoGrade)) out.autoGrade = x.autoGrade
  out.autoGood = x?.autoGood !== false
  // impostazioni salvate prima del 28/12/2026 (senza v) con la distanza di allora, 0,20%–0,35%: passano a 0,20% fisso
  if (x && !(x.v >= 2) && out.trailMin === 0.2 && out.trailMax === 0.35) out.trailMax = 0.2
  out.v = 2
  if (out.trailMin > out.trailMax) out.trailMax = out.trailMin
  if (out.sMin > out.sMax) out.sMax = out.sMin
  return out
}
export const exitOf = s => Object.fromEntries(Object.keys(EXIT_DEFAULTS).map(k => [k, s[k]]))
export const tightOf = s => ({ ...exitOf(s), beMargin: s.sMargin, trailAtr: s.sAtr, trailMin: s.sMin, trailMax: s.sMax })
// guadagno o perdita di una posizione aperta a un certo prezzo, commissioni dei due lati comprese
export const upnlOf = (t, px) => (px > 0 ? t.side * (px - t.entry) * t.qty - t.qty * (t.entry + px) * FEE / 100 : null)
export const CASHBACK = 30 // % delle commissioni, solo mostrato: mai contato

// cashback stimato di un segnale, in R (30% delle commissioni di entrata e uscita): mostrato a parte, mai dentro il risultato
export const cashbackR = g => (g?.entry > 0 && g.stop > 0 ? CASHBACK / 100 * 2 * g.entry * FEE / 100 / (Math.abs(g.entry - g.stop) + (g.entry + g.stop) * COST_PCT / 200) : null)

// ---------- Uscita «Pareggio e segui» ----------
// Pareggio netto: il prezzo a cui, pagate le commissioni vere dei due lati (fee, % per lato) e lo slittamento medio d'uscita (slip, %), il risultato è zero
export function bePrice(side, entry, fee = FEE, slip = SLIP) {
  const f = fee / 100, k = slip / 100
  return side > 0 ? entry * (1 + f) / ((1 - k) * (1 - f)) : entry * (1 - f) / ((1 + k) * (1 + f))
}
// distanza dello stop dal prezzo migliore, in %
export function trailOf(exit, atrPct, tight = false) {
  const d = atrPct > 0 ? Math.min(exit.trailMax, Math.max(exit.trailMin, atrPct * exit.trailAtr)) : exit.trailMax
  return tight ? Math.min(d, exit.trailTight) : d
}
// arrotondato dal lato che protegge di più: il pareggio non si perde per un decimale
export const roundStop = (side, p, dec) => { const k = 10 ** dec; return Number((side > 0 ? Math.ceil(p * k - 1e-6) / k : Math.floor(p * k + 1e-6) / k).toFixed(dec)) }
// Tutti i prezzi arrivati tra un controllo e l'altro, in ordine: ticks = [{ p, t, est }]. x come followStep, più stop (attuale) e dec.
// w = stop nuovo, o null se non si muove; cross = ora del primo prezzo che lo ha fatto muovere (est = ricavata da una candela, poll = prezzo letto a richiesta: non esatta).
export function followTicks(x, st, ticks, atrPct) {
  let s = { on: !!st?.on, best: st?.best ?? null, tight: !!st?.tight }, w = null, cross = null, est = false, poll = false
  for (const k of ticks) {
    const { want, ...n } = followStep(x, s, k.p, atrPct)
    s = n
    if (want === null) continue
    const r = roundStop(x.side, want, x.dec)
    if (x.side * (r - x.stop) > 0 && x.side * (r - x.stop) / k.p * 100 >= x.exit.stopStep) { if (cross === null) { cross = k.t; est = !!k.est; poll = !k.x && !est } w = r }
  }
  return { st: s, w, cross, est, poll }
}
// Prezzo a cui lo stop comincerà a muoversi: lo scatto al pareggio, poi stop attuale + distanza + spostamento minimo
export function riseAt({ side, be, exit, stop, on, tight = false }, atrPct) {
  return on ? stop / (1 - side * (trailOf(exit, atrPct, tight) + exit.stopStep) / 100) : be * (1 + side * exit.beMargin / 100)
}
// ritardo tra soglia superata e stop mosso: quanti spostamenti, somma e massimo in ms (solo quelli con l'ora esatta)
export const addLag = (g, m) => (m.est || m.poll || !(m.cross > 0) ? g || null : { n: (g?.n || 0) + 1, sum: (g?.sum || 0) + Math.max(0, m.at - m.cross), max: Math.max(g?.max || 0, m.at - m.cross) })
// Un passo a ogni prezzo letto. x = { side, be, target, exit }; st = { on, best, tight }. want = stop voluto (null: si aspetta ancora il pareggio)
export function followStep(x, st, price, atrPct) {
  const { side, be, exit } = x, out = { on: !!st?.on, best: st?.best ?? null, tight: !!st?.tight, want: null }
  if (x.target > 0 && side * (price - x.target) >= 0) out.tight = true
  if (!out.on) {
    if (side * (price - be * (1 + side * exit.beMargin / 100)) < 0) return out
    out.on = true; out.best = price
  }
  if (side * (price - out.best) > 0) out.best = price
  const d = trailOf(exit, atrPct, out.tight)
  const trail = out.best * (1 - side * d / 100)
  out.want = side * (trail - be) > 0 ? trail : be
  return out
}
// Stato letto dallo stop vero: in attesa, pareggio protetto, sto seguendo
export function exitPhase({ side, stop, be }) {
  const d = side * (stop - be) / be
  return d < -2e-5 ? 'attesa' : d < 2e-4 ? 'pareggio' : 'segue'
}
export const PHASES = { attesa: 'In attesa del pareggio', pareggio: 'Pareggio protetto', segue: 'Sto seguendo' }

// R:R netto: guadagno al target meno i costi, diviso la perdita allo stop più i costi. 1R = perdita vera allo stop, costi compresi.
export function netRR(entry, stop, target) {
  if (!(entry > 0) || !(stop > 0) || !(target > 0)) return null
  const side = target > entry ? 1 : -1
  const c = COST_PCT / 200
  const risk = side * (entry - stop) + (entry + stop) * c, gain = side * (target - entry) - (entry + target) * c
  return risk > 0 && side * (entry - stop) > 0 ? gain / risk : null
}

// ---------- Strumenti ----------
const tr = (b, p) => (p ? Math.max(b.h, p.c) - Math.min(b.l, p.c) : b.h - b.l)
export function atrOf(bars, n = 14) {
  const out = new Array(bars.length).fill(null)
  let sum = 0
  for (let i = 0; i < bars.length; i++) {
    sum += tr(bars[i], bars[i - 1])
    if (i >= n) sum -= tr(bars[i - n], bars[i - n - 1])
    if (i >= n - 1) out[i] = sum / n
  }
  return out
}
// trend con media esponenziale a 50: 1 rialzista, -1 ribassista, 0 laterale o dati insufficienti
export function trendOf(bars) {
  if (bars.length < 60) return 0
  let e = bars[0].c, before = null
  const k = 2 / 51
  bars.forEach((b, i) => { e += k * (b.c - e); if (i === bars.length - 6) before = e })
  const c = bars.at(-1).c
  return c > e && e > before ? 1 : c < e && e < before ? -1 : 0
}
const quant = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))] }
const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
const ext = (b, s) => (s > 0 ? b.h : b.l)
const outOf = z => (z.side > 0 ? z.hi : z.lo)      // bordo esterno della fascia (oltre = fuori)
const inOf = z => (z.side > 0 ? z.lo : z.hi)       // bordo interno
const midOf = z => (z.lo + z.hi) / 2

function pivots(bars, last, k, back) {
  const out = []
  for (let p = Math.max(k, last - back); p <= last - k; p++) {
    let hi = true, lo = true
    for (let d = 1; d <= k && (hi || lo); d++) {
      if (bars[p].h < bars[p - d].h || bars[p].h < bars[p + d].h) hi = false
      if (bars[p].l > bars[p - d].l || bars[p].l > bars[p + d].l) lo = false
    }
    if (hi) out.push({ i: p, t: bars[p].t, side: 1, p: bars[p].h })
    if (lo) out.push({ i: p, t: bars[p].t, side: -1, p: bars[p].l })
  }
  return out
}

// passo dei numeri tondi: circa l'1% del prezzo (BTC a 50.000 → ogni 500)
export function roundStep(price) {
  const m = price * 0.0075, e = 10 ** Math.floor(Math.log10(m))
  return m <= e ? e : m <= 5 * e ? 5 * e : 10 * e
}

// ---------- Livelli evidenti ----------
// Ogni livello è una fascia { side, lo, hi, w, kinds, names, from }: side 1 = liquidità sopra (massimi), -1 = sotto (minimi).
// Un livello già superato da un prezzo successivo non c'è più: i suoi stop sono già stati presi.
const NAMES = {
  uguali: s => (s > 0 ? 'massimi uguali' : 'minimi uguali'), swing: s => (s > 0 ? 'massimo evidente' : 'minimo evidente'),
  swing1h: s => `${s > 0 ? 'massimo' : 'minimo'} a 1 ora`, swing4h: s => `${s > 0 ? 'massimo' : 'minimo'} a 4 ore`,
  ieri: s => (s > 0 ? 'massimo di ieri' : 'minimo di ieri'), sessione: s => (s > 0 ? 'massimo di sessione' : 'minimo di sessione'),
  coda1h: () => 'coda a 1 ora', coda4h: () => 'coda a 4 ore', tondo: () => 'numero tondo', manuale: () => 'livello tuo', range: s => (s > 0 ? 'bordo alto del range' : 'bordo basso del range'),
}
const WEIGHT = { uguali: 2, swing: 2, swing1h: 3, swing4h: 4, ieri: 3, sessione: 2, coda1h: 2, coda4h: 3, tondo: 1, manuale: 3, range: 3 }
const HTF = new Set(['swing1h', 'swing4h', 'coda1h', 'coda4h', 'ieri'])
const SESSIONS = [[0, 8, 'Asia'], [8, 13, 'Londra'], [13, 21, 'New York']] // ore UTC

export function levelsAt(bars, last, a, { b1h = [], b4h = [], stock = false, manual = [], ms = TF_MS['5m'] } = {}) {
  const now = bars[last].t + ms, price = bars[last].c
  const raw = []
  const push = (kind, side, lo, hi, from, extra = {}) => raw.push({ side, lo, hi, w: WEIGHT[kind] + (extra.plus || 0), kinds: [kind], names: [extra.name || NAMES[kind](side)], from })
  // nessun prezzo oltre il livello dopo la sua nascita (candele d'entrata e del timeframe superiore già chiuse)
  const alive = (side, p, t, more = []) => {
    for (let k = last; k >= 0 && bars[k].t > t; k--) if (side * (ext(bars[k], side) - p) > 0) return false
    for (const b of more) if (b.t > t && side * (ext(b, side) - p) > 0) return false
    return true
  }
  // massimi e minimi uguali: due o più punti di svolta quasi allo stesso prezzo
  const tol = 0.2 * a, pv = pivots(bars, last, 3, 200)
  for (const side of [1, -1]) {
    const list = pv.filter(x => x.side === side).reverse(), used = new Set()
    for (const x of list) {
      if (used.has(x)) continue
      const grp = [x]
      for (const y of list) if (y !== x && !used.has(y) && Math.abs(y.p - x.p) <= tol && grp.every(g => Math.abs(g.i - y.i) >= 5)) grp.push(y)
      if (grp.length < 2) continue
      const lo = Math.min(...grp.map(g => g.p)), hi = Math.max(...grp.map(g => g.p)), t0 = Math.min(...grp.map(g => g.t))
      if (!alive(side, side > 0 ? hi : lo, t0)) continue
      grp.forEach(g => used.add(g))
      push('uguali', side, lo, hi, t0, { plus: grp.length > 2 ? 1 : 0 })
    }
  }
  for (const x of pivots(bars, last, 12, 300)) if (alive(x.side, x.p + x.side * 0.1 * a, x.t)) push('swing', x.side, x.p, x.p, x.t)
  // timeframe superiori: punti di svolta e code lunghe
  for (const [hb, sk, ck, ms] of [[b1h, 'swing1h', 'coda1h', TF_MS['1h']], [b4h, 'swing4h', 'coda4h', TF_MS['4h']]]) {
    const h = hb.filter(b => b.t + ms <= now)
    if (h.length < 20) continue
    for (const x of pivots(h, h.length - 1, 3, 120)) if (alive(x.side, x.p, x.t + ms - 1, h.filter(b => b.t > x.t))) push(sk, x.side, x.p, x.p, x.t)
    const A = atrOf(h)
    for (let i = Math.max(15, h.length - 60); i < h.length; i++) {
      const b = h[i], R = b.h - b.l
      if (!(R >= A[i - 1])) continue
      for (const side of [1, -1]) {
        const wick = side > 0 ? b.h - Math.max(b.o, b.c) : Math.min(b.o, b.c) - b.l
        if (wick >= 0.5 * R && alive(side, ext(b, side), b.t + ms - 1, h.slice(i + 1))) push(ck, side, ext(b, side), ext(b, side), b.t)
      }
    }
  }
  // massimo e minimo del giorno prima (giorno di New York per i titoli, UTC per le crypto) e dell'ultima sessione finita
  const dayOf = t => (stock ? ny(t).date : new Date(t).toISOString().slice(0, 10))
  const h1 = b1h.filter(b => b.t + TF_MS['1h'] <= now)
  if (h1.length) {
    const today = dayOf(now - 1), prev = h1.map(b => dayOf(b.t)).filter(d => d < today).at(-1)
    const day = h1.filter(b => dayOf(b.t) === prev)
    if (day.length >= 6) for (const side of [1, -1]) { const p = side > 0 ? Math.max(...day.map(b => b.h)) : Math.min(...day.map(b => b.l)); if (alive(side, p, day.at(-1).t + TF_MS['1h'] - 1)) push('ieri', side, p, p, day[0].t) }
  }
  let sess = null
  const d0 = Math.floor(now / 864e5) * 864e5
  for (const base of [d0 - 864e5, d0]) for (const [x, y, name] of SESSIONS) if (base + y * 3600000 <= now) sess = { from: base + x * 3600000, to: base + y * 3600000, name }
  const sb = bars.slice(0, last + 1).filter(b => b.t >= sess.from && b.t < sess.to)
  if (sb.length >= 10) for (const side of [1, -1]) { const p = side > 0 ? Math.max(...sb.map(b => b.h)) : Math.min(...sb.map(b => b.l)); if (alive(side, p, sess.to - 1)) push('sessione', side, p, p, sess.from, { name: `${side > 0 ? 'massimo' : 'minimo'} della sessione ${sess.name}` }) }
  // numeri tondi sopra e sotto il prezzo
  const st = roundStep(price)
  for (const p of [Math.floor(price / st) * st, Math.floor(price / st) * st + st]) if (p !== price) push('tondo', p > price ? 1 : -1, p, p, bars[Math.max(0, last - 50)].t, { name: `numero tondo ${+p.toPrecision(6)}` })
  for (const m of manual) if (m.type === 'level' && m.at <= now) raw.push({ side: price < m.p ? 1 : -1, lo: m.p, hi: m.p, w: WEIGHT.manuale, kinds: ['manuale'], names: [NAMES.manuale()], from: m.at, manual: m.id })
  // livelli dello stesso lato quasi allo stesso prezzo: uno solo, più forte
  const out = []
  for (const side of [1, -1]) {
    for (const z of raw.filter(x => x.side === side).sort((x, y) => x.lo - y.lo)) {
      const p = out.at(-1)
      if (p && p.side === side && z.lo - p.hi <= 0.2 * a && Math.max(z.hi, p.hi) - p.lo <= 0.6 * a) {
        p.w = Math.max(p.w, z.w) + 0.5
        p.hi = Math.max(p.hi, z.hi); p.from = Math.min(p.from, z.from); if (z.manual) p.manual = z.manual
        for (const k of z.kinds) if (!p.kinds.includes(k)) p.kinds.push(k)
        for (const n of z.names) if (!p.names.includes(n)) p.names.push(n)
      } else out.push({ ...z, kinds: [...z.kinds], names: [...z.names] })
    }
  }
  return out
}

// ---------- Range ----------
// Da 24 a 120 candele: almeno 2 tocchi per bordo, candele più corte di prima, nessuna chiusura accettata fuori, niente pendenza.
// I bordi sono fasce tra l'ultima chiusura estrema e il livello delle code.
export function detectRange(bars, i, atr, minT = 0) {
  const a = atr[i]
  if (!a) return null
  for (const L of [120, 100, 80, 64, 52, 42, 34, 28, 24]) {
    const s0 = i - L + 1
    if (s0 < 10 || bars[s0].t <= minT) continue
    const seg = bars.slice(s0, i + 1)
    const U = quant(seg.map(b => b.h), 0.94), D = quant(seg.map(b => b.l), 0.06), H = U - D
    if (!(H >= 2.5 * a && H <= 12 * a)) continue
    const c = seg.at(-1).c
    if (c > U || c < D) continue
    let run = 0, bad = false
    for (const b of seg) { run = b.c > U + 0.1 * H || b.c < D - 0.1 * H ? run + 1 : 0; if (run >= 2) { bad = true; break } }
    if (bad) continue
    const th = Math.floor(L / 3)
    if (Math.abs(mean(seg.slice(0, th).map(b => b.c)) - mean(seg.slice(-th).map(b => b.c))) > 0.35 * H) continue
    const t = touches(seg, U, D)
    if (t.up < 2 || t.dn < 2) continue
    const before = bars.slice(Math.max(1, s0 - 30), s0).map((b, k) => tr(b, bars[Math.max(1, s0 - 30) + k - 1]))
    const half = seg.slice(-Math.floor(L / 2)).map((b, k, arr) => tr(b, arr[k - 1]))
    if (mean(half) > mean(before)) continue
    const near = seg.map(b => b.c).filter(x => x <= U + 0.1 * H && x >= D - 0.1 * H)
    const mxC = Math.max(...near), mnC = Math.min(...near), w = 0.05 * a
    const top = { lo: Math.max(Math.min(mxC, U) - w, U - 0.2 * H), hi: Math.max(mxC, U) + w }
    const bot = { lo: Math.min(mnC, D) - w, hi: Math.min(Math.max(mnC, D) + w, D + 0.2 * H) }
    return { id: `r${bars[s0].t}`, from: bars[s0].t, at: bars[i].t, top, bot, up: t.up, dn: t.dn, swept: {}, manual: false }
  }
  return null
}
function touches(seg, U, D) {
  const H = U - D, tol = 0.12 * H
  let up = 0, dn = 0, inU = false, inD = false
  for (const b of seg) {
    if (b.h >= U - tol) { if (!inU) up++; inU = true } else if (b.c < U - 0.35 * H) inU = false
    if (b.l <= D + tol) { if (!inD) dn++; inD = true } else if (b.c > D + 0.35 * H) inD = false
  }
  return { up, dn }
}
export const rangeInfo = r => {
  const h = r.top.hi - r.bot.lo, pct = h / midOf({ lo: r.bot.lo, hi: r.top.hi }) * 100
  return { pct, narrow: pct < NARROW_X * COST_PCT }
}
const edges = r => [
  { side: 1, lo: r.top.lo, hi: r.top.hi, w: WEIGHT.range, kinds: ['range'], names: [NAMES.range(1)], from: r.from, range: r.id },
  { side: -1, lo: r.bot.lo, hi: r.bot.hi, w: WEIGHT.range, kinds: ['range'], names: [NAMES.range(-1)], from: r.from, range: r.id },
]

// Tutte le fasce valide: bordi dei range (che assorbono i livelli vicini) e livelli. inside = livello dentro un range
export function zonesAt(bars, last, a, ranges, ctx) {
  const lv = levelsAt(bars, last, a, ctx), ed = ranges.flatMap(edges)
  const rest = []
  for (const z of lv) {
    const e = ed.find(x => x.side === z.side && z.lo <= x.hi + 0.25 * a && z.hi >= x.lo - 0.25 * a)
    if (e) { e.w += 0.5; for (const k of z.kinds) if (!e.kinds.includes(k)) e.kinds.push(k); for (const n of z.names) if (!e.names.includes(n)) e.names.push(n); continue }
    rest.push({ ...z, inside: ranges.some(r => midOf(z) > r.bot.lo && midOf(z) < r.top.hi) })
  }
  return [...ed, ...rest]
}

// ---------- Stop e target ----------
// Margine oltre l'estremo legato alla volatilità; bersaglio sulla liquidità opposta, poco prima del livello, poi la struttura superiore.
const STOP_BUF = 0.15, TARGET_BUF = 0.1
export function targetsFor(zones, side, entry, a) {
  const near = z => (side > 0 ? z.lo : z.hi)
  const list = zones.filter(z => z.side === side && side * (near(z) - entry) > 0.8 * a && (z.w >= 2 || z.kinds.includes('manuale')))
    .sort((x, y) => side * (near(x) - near(y)))
  const local = list.filter(z => z.kinds.some(k => ['uguali', 'swing', 'range', 'sessione', 'manuale', 'ieri'].includes(k)))
  const edge = local.find(z => z.range)
  const t1 = edge || local[0] || list[0] || null
  if (!t1) return []
  const price = z => near(z) - side * TARGET_BUF * a
  const t2 = list.find(z => side * (near(z) - near(t1)) > 0.5 * a && z.kinds.some(k => HTF.has(k)))
  return [t1, t2].filter(Boolean).map(z => ({ p: price(z), why: z.names.slice(0, 2).join(' e ') }))
}
const fallback = (side, entry, stop) => [{ p: entry + side * 2 * Math.abs(entry - stop), why: 'nessun livello davanti: stima a 2 volte il rischio', est: true }]

// Stop e target per un'apertura senza segnale (o dal lato opposto al segnale): oltre la liquidità più vicina dietro il prezzo
export function planFor({ zones, atr: a, side, price }) {
  const back = zones.filter(z => z.side === -side && (z.w >= 2) && side * (price - outOf(z)) > 0.4 * a).sort((x, y) => side * (outOf(y) - outOf(x)))
  const z = back[0]
  const stop = z ? outOf(z) - side * STOP_BUF * a : price - side * 1.5 * a
  const targets = targetsFor(zones, side, price, a)
  return { stop, stopWhy: z ? `oltre ${z.names.slice(0, 2).join(' e ')}` : 'nessun livello vicino: 1,5 volte la volatilità', targets: targets.length ? targets : fallback(side, price, stop) }
}

// ---------- Motore ----------
export const newState = tf => ({ tf, lastT: 0, range: null, minT: 0, man: {}, pend: [], broken: [], recent: [], past: [], last: null, since: null })
const RANGE_MAX = 600, RETEST_MAX = 60, COOL = 12

function buildSignal({ kind, side, zone, extreme, bars, i, a, zones, ctx, minRR, first }) {
  const b = bars[i], entry = b.c, vera = KINDS[kind].truth === 'vera'
  let base = vera ? inOf(zone) : extreme
  if (kind === 'retest') base = side > 0 ? Math.min(extreme, base) : Math.max(extreme, base)
  let stop = base - side * STOP_BUF * a
  if (side * (entry - stop) < 0.3 * a) stop = entry - side * 0.3 * a
  const targets = targetsFor(zones, side, entry, a)
  if (!targets.length) targets.push(...fallback(side, entry, stop))
  const rr = netRR(entry, stop, targets[0].p) ?? 0
  // voto con i motivi
  const why = []
  let score = 0
  const add = (pts, txt) => { score += pts; why.push({ pts, txt }) }
  const htf = zone.kinds.filter(k => HTF.has(k))
  if (htf.length) add(2, `livello del timeframe superiore: ${htf.map(k => NAMES[k](zone.side)).join(', ')}`)
  else if (zone.w >= 3) add(1, `livello evidente: ${zone.names.slice(0, 2).join(', ')}`)
  else add(0, `livello solo locale: ${zone.names[0]}`)
  const t1 = trendOf(ctx.h1), t4 = trendOf(ctx.h4)
  const sum = side * (t1 + t4)
  add(sum > 0 ? 1 : sum < 0 ? -1 : 0, sum > 0 ? 'a favore del trend a 1 e 4 ore' : sum < 0 ? 'contro il trend a 1 e 4 ore' : 'trend a 1 e 4 ore non deciso')
  const f = first || b, R = f.h - f.l || 1e-9
  if (vera) {
    const body = Math.abs(f.c - f.o) / R
    add(body >= 0.6 ? 1 : 0, body >= 0.6 ? 'chiusura convinta oltre il livello' : 'candela di rottura poco convinta')
  } else {
    const wick = (side > 0 ? Math.min(f.o, f.c) - f.l : f.h - Math.max(f.o, f.c)) / R, pos = side > 0 ? (f.c - f.l) / R : (f.h - f.c) / R
    add(wick >= 0.5 && pos >= 0.6 ? 1 : 0, wick >= 0.5 && pos >= 0.6 ? 'coda lunga e chiusura forte dalla parte opposta' : 'coda poco netta')
  }
  const cb = side * (b.c - b.o)
  add(cb >= 0.4 * a ? 1 : 0, cb >= 0.4 * a ? 'candela di conferma forte' : 'conferma debole ma valida')
  const k0 = bars.findIndex(x => x.t === f.t), avg = mean(bars.slice(Math.max(0, k0 - 20), k0).map(x => x.v || 0)), vr = avg > 0 ? (f.v || 0) / avg : 1
  if (kind === 'falso') add(vr <= 1.2 ? 1 : vr >= 2 ? -1 : 0, `volume dell'uscita ${vr.toFixed(1)}× la media${vr <= 1.2 ? ': uscita senza convinzione' : vr >= 2 ? ': l\'uscita aveva forza' : ''}`)
  else add(vr >= 1.5 ? 1 : 0, `volume ${vr.toFixed(1)}× la media`)
  add(rr >= 2.5 ? 2 : rr >= minRR ? 1 : rr < 1 ? -1 : 0, `R:R netto ${rr.toFixed(1)}`)
  if (kind === 'bilaterale') add(1, 'stop presi da tutti e due i lati')
  const grade = score >= 5 ? 'A' : score >= 3 ? 'B' : 'C'
  // suggerimento
  const good = rr >= minRR, far = vera && kind !== 'retest' && side * (entry - outOf(zone)) > a
  let advice, reason
  if (vera && kind !== 'retest' && (far || !good)) { advice = 'retest'; reason = far ? 'il prezzo è già lontano dal livello rotto: lo stop sarebbe largo' : `da qui il R:R netto è ${rr.toFixed(1)}, sotto ${minRR}` }
  else if (!good) { advice = 'fuori'; reason = `R:R netto ${rr.toFixed(1)}, sotto ${minRR}: costi e distanza dello stop non sono ripagati` }
  else if (grade === 'C') { advice = 'fuori'; reason = `voto C: ${why.filter(x => x.pts <= 0).slice(0, 2).map(x => x.txt).join(', ')}` }
  else { advice = side > 0 ? 'long' : 'short'; reason = why.filter(x => x.pts > 0).slice(0, 2).map(x => x.txt).join(', ') }

  return {
    kind, side, t: b.t, grade, score, why, advice, reason, good, truth: KINDS[kind].truth, entry, stop, targets, rr,
    level: { lo: zone.lo, hi: zone.hi, side: zone.side, name: zone.names.slice(0, 3).join(' · '), manual: !!zone.manual || !!zone.manualRange }, sweepT: f.t, extreme, atr: a, trend1h: t1, trend4h: t4,
  }
}

// Avanza con le candele nuove. state null = primo giro: ricostruisce la situazione dalle candele passate (segnali con warm = true:
// si vedono sul grafico, non vanno nello storico né nelle notifiche). infos = range riconosciuto, sweep in corso, setup annullato.
export function advance(state, bars, { b1h = [], b4h = [], stock = false, manual = [], minRR = 1.5, tf = '5m' } = {}) {
  const signals = [], infos = []
  if (bars.length < 80) return { state: state || newState(tf), signals, infos, zones: [], atr: null }
  let st = state ? structuredClone(state) : null
  if (!st || st.tf !== tf || st.lastT < bars[70].t) { const since = st?.since; st = newState(tf); st.since = since || null }
  const warmTo = state && state.tf === tf && state.lastT >= bars[70].t ? 0 : bars.at(-1).t
  const atr = atrOf(bars), start = Math.max(70, bars.findIndex(b => b.t > st.lastT))
  const manR = () => manual.filter(m => m.type === 'range')
  const ctxAt = t => ({ b1h, b4h, stock, ms: TF_MS[tf], manual: manual.filter(m => m.at <= t) })
  const rangesAt = (t, a) => {
    const list = []
    for (const m of manR()) {
      if (m.at > t || st.man[m.id]?.ended) continue
      const w = 0.1 * a
      list.push({ id: m.id, from: m.from || m.at, at: m.at, top: { lo: m.top - w, hi: m.top + w }, bot: { lo: m.bottom - w, hi: m.bottom + w }, swept: (st.man[m.id] ||= { swept: {} }).swept, manual: true })
    }
    // un range tuo prende il posto di quello automatico che gli si sovrappone
    if (st.range && list.some(r => Math.min(r.top.hi, st.range.top.hi) - Math.max(r.bot.lo, st.range.bot.lo) > 0.5 * (st.range.top.hi - st.range.bot.lo))) { st.range = null; st.minT = t }
    if (st.range) list.push(st.range)
    return list
  }
  const endRange = (id, t, how) => {
    if (st.range?.id === id) { st.past = [...st.past, { ...st.range, end: t, how }].slice(-6); st.range = null; st.minT = t }
    else if (st.man[id]) { st.man[id].ended = t; st.man[id].how = how }
  }
  if (start >= 0 && bars.at(-1).t > st.lastT) for (let i = start; i < bars.length; i++) {
    const b = bars[i], prev = bars[i - 1], a = atr[i - 1], warm = b.t <= warmTo
    const ranges = rangesAt(b.t, a), zones = zonesAt(bars, i - 1, a, ranges, ctxAt(b.t))
    const found = []
    const info = (type, z, side, extra = {}) => !infos.some(x => x.type === type && x.t === b.t && x.side === side) && infos.push({ type, t: b.t, side, level: { lo: z.lo, hi: z.hi, name: z.names.slice(0, 2).join(' e ') }, warm, ...extra })
    // 1. livelli rotti in attesa di retest
    st.broken = st.broken.filter(r => {
      const z = r.zone, s = z.side, o = outOf(z)
      if (s * (b.c - midOf(z)) < 0 || (b.t - r.t) / TF_MS[tf] > RETEST_MAX) return false
      if (r.touch) {
        r.touch.x = s > 0 ? Math.min(r.touch.x, b.l) : Math.max(r.touch.x, b.h)
        if (s * (b.c - b.o) > 0.1 * a && s * (b.c - prev.c) > 0 && s * (b.c - o) > 0) { found.push({ kind: 'retest', side: s, zone: z, extreme: r.touch.x, first: r.first }); return false }
        return ++r.touch.n <= 3
      }
      if (r.away && s * (ext(b, -s) - o) <= 0.15 * a) r.touch = { x: ext(b, -s), n: 0 }
      if (s * (ext(b, s) - o) >= 0.7 * a) r.away = true
      return true
    })
    // 2. tentativi in corso: la candela dopo decide
    const pend = st.pend
    st.pend = []
    for (const p of pend) {
      const z = p.zone, s = z.side, out = s * (b.c - outOf(z)) > 0, inside = s * (b.c - midOf(z)) < 0
      const wentOver = s * (ext(b, s) - p.x) > 0
      if (wentOver) p.x = ext(b, s)
      if (p.type === 'dentro') {
        if (out) { info('annullato', z, -s, { why: 'la candela dopo ha chiuso oltre il livello: non era un rifiuto' }); st.pend.push({ ...p, type: 'fuori', closes: 1, grey: 0, first: b }); continue }
        const ok = inside && !wentOver && -s * (b.c - b.o) >= 0.15 * a && -s * (b.c - prev.c) > 0
        if (ok) found.push({ kind: p.closedOut && z.range ? 'falso' : 'sweep', side: -s, zone: z, extreme: p.x, first: p.first, closedOut: !!p.closedOut })
        else info('annullato', z, -s, { why: 'la candela dopo non ha confermato il rientro' })
        continue
      }
      if (out) {
        if (s * (b.c - b.o) > 0 && p.closes >= 1) { found.push({ kind: 'breakout', side: s, zone: z, extreme: p.x, first: p.first }); continue }
        p.closes++
        if (p.closes <= 3) st.pend.push(p); else if (z.range) endRange(z.range, b.t, 'uscita senza una direzione chiara')
      } else if (inside) {
        if (p.closes <= 2 && p.grey <= 1) { st.pend.push({ ...p, type: 'dentro', closedOut: p.closes > 0 }); info('sweep', z, -s) }
        if (z.range) markSwept(st, z.range, s, b.t)
      } else if (++p.grey <= 2) st.pend.push(p) // zona grigia: nessun permesso
    }
    // 3. nuove bucature
    for (const z of zones) {
      const s = z.side, o = outOf(z)
      if (s * (prev.c - o) > 0 || s * (ext(b, s) - o) <= 0.03 * a) continue
      if (z.inside) continue // livelli dentro un range: è il centro, nessun avviso
      if (st.pend.some(p => p.zone.side === s && Math.abs(outOf(p.zone) - o) <= 0.1 * a)) continue
      const base = { zone: z, x: ext(b, s), first: b, closes: 0, grey: 0 }
      if (s * (b.c - o) > 0) st.pend.push({ ...base, type: 'fuori', closes: 1 })
      else if (s * (b.c - midOf(z)) < 0 || z.hi - z.lo < 1e-12) { st.pend.push({ ...base, type: 'dentro' }); if (z.range) markSwept(st, z.range, s, b.t); info('sweep', z, -s) }
      else st.pend.push({ ...base, type: 'fuori', grey: 1 })
    }
    // 4. accettazioni: fine del range, livelli rotti da ricordare per il retest, sweep bilaterale
    for (const f of found) {
      if (f.kind !== 'breakout') continue
      if (f.zone.range) {
        const r = ranges.find(x => x.id === f.zone.range), sw = r ? (st.man[r.id]?.swept || r.swept) : null
        if (sw?.[1] && sw?.[-1]) f.kind = 'bilaterale'
        endRange(f.zone.range, b.t, f.side > 0 ? 'breakout accettato sopra' : 'breakout accettato sotto')
      }
      if (f.zone.w >= 2) st.broken = [...st.broken, { zone: f.zone, t: b.t, away: false, touch: null, first: f.first }].slice(-6)
    }
    // 5. un solo segnale per candela: il comportamento e il livello più importanti
    const PR = { bilaterale: 5, falso: 4, retest: 3, sweep: 2, breakout: 1 }
    // (un numero tondo da solo conta solo se bucato con la coda: attraversarlo in un movimento non è uno sweep)
    const cand = found.filter(f => f.zone.w >= 2 || (f.kind === 'sweep' && !f.closedOut)).sort((x, y) => PR[y.kind] - PR[x.kind] || y.zone.w - x.zone.w)[0]
    if (cand && !st.recent.some(r => r.kind === cand.kind && r.side === cand.side && (b.t - r.t) / TF_MS[tf] < COOL && Math.abs(r.p - outOf(cand.zone)) <= 0.5 * a)) {
      const over = found.filter(f => f.kind === cand.kind && f.side === cand.side && f !== cand)
      const names = [...new Set([cand.zone, ...over.map(f => f.zone)].flatMap(z => z.names))], kinds = [...new Set([cand.zone, ...over.map(f => f.zone)].flatMap(z => z.kinds))]
      const now = b.t + TF_MS[tf]
      const sg = buildSignal({
        ...cand, zone: { ...cand.zone, names, kinds }, bars, i, a, minRR, zones: zonesAt(bars, i, a, rangesAt(b.t, a), ctxAt(b.t)),
        ctx: { h1: b1h.filter(x => x.t + TF_MS['1h'] <= now), h4: b4h.filter(x => x.t + TF_MS['4h'] <= now) },
      })
      const r = ranges.find(x => x.id === cand.zone.range), sw = r ? (st.man[r.id]?.swept || r.swept) : null
      if (['sweep', 'falso'].includes(cand.kind) && sw?.[1] && sw?.[-1]) sg.note = 'Anche l\'altro lato del range è già stato preso: può essere uno sweep bilaterale, la direzione vera arriva per ultima.'
      signals.push({ ...sg, warm })
      st.recent = [...st.recent, { kind: cand.kind, side: cand.side, t: b.t, p: outOf(cand.zone) }].slice(-12)
      st.last = { type: 'segnale', kind: cand.kind, side: cand.side, grade: sg.grade, t: b.t }
    }
    // 6. range: si segue quello attivo, altrimenti si cerca
    if (st.range) {
      const seg = bars.filter(x => x.t >= st.range.from && x.t <= b.t)
      if (seg.length > 20 && seg[0].t === st.range.from) { const t = touches(seg, st.range.top.hi, st.range.bot.lo); st.range.up = Math.max(st.range.up, t.up); st.range.dn = Math.max(st.range.dn, t.dn) }
      if ((b.t - st.range.from) / TF_MS[tf] > RANGE_MAX) endRange(st.range.id, b.t, 'troppo vecchio')
    } else if (!rangesAt(b.t, a).length && !st.pend.some(p => p.type === 'fuori')) {
      const r = detectRange(bars, i, atr, st.minT)
      if (r) { st.range = r; st.last = { type: 'range', t: b.t }; infos.push({ type: 'range', t: b.t, range: r, warm }) }
    }
    st.lastT = b.t
  }
  const li = bars.length - 1, a = atr[li]
  const zones = zonesAt(bars, li, a, rangesAt(bars[li].t, a), ctxAt(bars[li].t))
  return { state: st, signals, infos, zones, atr: a, ranges: rangesAt(bars[li].t, a) }
}
function markSwept(st, id, s, t) {
  if (st.range?.id === id) st.range.swept[s] = t
  else if (st.man[id]) st.man[id].swept[s] = t
}

// Esito di un segnale, anche se non sei entrato. Se nella stessa candela ci sono stop e target conta lo stop. 1R = perdita allo stop con i costi.
export const OUTCOME_MAX = 48 * 3600000
export function followOutcome(sg, bars, tf) {
  const tp = sg.targets[0].p
  for (const b of bars) {
    if (b.t <= (sg.checkedT || sg.t)) continue
    sg.checkedT = b.t
    const hitS = sg.side > 0 ? b.l <= sg.stop : b.h >= sg.stop, hitT = sg.side > 0 ? b.h >= tp : b.l <= tp
    if (hitS) return Object.assign(sg, { outcome: 'stop', R: -1, endT: b.t })
    if (hitT) return Object.assign(sg, { outcome: 'target', R: sg.rr, endT: b.t })
    if (b.t + TF_MS[tf] - sg.t >= OUTCOME_MAX) {
      const c = COST_PCT / 200, risk = Math.abs(sg.entry - sg.stop) + (sg.entry + sg.stop) * c
      return Object.assign(sg, { outcome: 'scaduto', R: (sg.side * (b.c - sg.entry) - (sg.entry + b.c) * c) / risk, endT: b.t })
    }
  }
  return sg
}
// Situazione di un segnale adesso, senza modificarlo: oltre alle candele chiuse conta quella in corso e il prezzo attuale.
// outcome valorizzato = finito (stop, target o scaduto): va nei passati e non si suggerisce più.
// Un segnale rivisto con candele da 1 minuto (da almeno 75 minuti prima): uscita attuale (stop o target), nuova e stretta.
// Dentro una candela non si sa cosa è stato toccato prima: conta sempre il caso peggiore e si segna (amb).
const M1 = 60000, M5 = 5 * M1
export function atrPctBy5(bars1) {
  const five = []
  for (const b of bars1) {
    const t = Math.floor(b.t / M5) * M5, x = five.at(-1)
    if (x?.t === t) { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c } else five.push({ t, o: b.o, h: b.h, l: b.l, c: b.c })
  }
  const a = atrOf(five), out = new Map()
  five.forEach((b, i) => { if (a[i]) out.set(b.t + M5, a[i] / b.c * 100) })
  return t => out.get(Math.floor(t / M5) * M5) ?? null // solo candele da 5 minuti già chiuse in quel momento
}
export function replaySignal(sg, bars1, { exit, tight, slip = SLIP }, prev = null) {
  const { side, entry, stop: stop0 } = sg, tp = sg.targets[0].p, be = bePrice(side, entry, FEE, slip), atrAt = atrPctBy5(bars1)
  const cIn = (FEE + SLIP) / 100, cOut = (FEE + slip) / 100, c0 = COST_PCT / 200, risk = Math.abs(entry - stop0) + (entry + stop0) * c0
  const R = px => (side * (px - entry) - entry * cIn - px * cOut) / risk
  const fresh = () => ({ stop: stop0, on: false, best: null, tight: false, R: null })
  const x = prev ? structuredClone(prev) : { at: sg.at - 1, b: fresh(), n: fresh(), s: fresh() }
  const done = (v, px, how, t) => Object.assign(v, { R: R(px), how, end: t })
  for (const b of bars1) {
    if (b.t <= x.at || b.t < sg.at) continue
    x.at = b.t
    const fav = side > 0 ? b.h : b.l, bad = side > 0 ? b.l : b.h, hit = p => side * (bad - p) <= 0, atr = atrAt(b.t), last = b.t + M1 - sg.at >= OUTCOME_MAX
    const fill = p => (side * (b.o - p) < 0 ? b.o : p) // apertura già oltre lo stop: si esce lì
    if (x.b.R === null) {
      const t = side * (fav - tp) >= 0
      if (hit(stop0)) { x.b.amb = t; done(x.b, fill(stop0), 'stop', b.t) } else if (t) done(x.b, tp, 'target', b.t); else if (last) done(x.b, b.c, 'scaduto', b.t)
    }
    for (const [v, e] of [[x.n, exit], [x.s, tight]]) {
      if (v.R !== null) continue
      const was = v.stop, r = followStep({ side, be, target: tp, exit: e }, v, fav, atr), how = p => (p === stop0 ? 'stop' : exitPhase({ side, stop: p, be }))
      if (hit(was)) { if (r.on && !v.on) v.amb = true; done(v, fill(was), how(was), b.t); continue }
      Object.assign(v, { on: r.on, best: r.best, tight: r.tight })
      if (r.want !== null && side * (r.want - was) / b.c * 100 >= e.stopStep) v.stop = r.want
      if (v.stop !== was && hit(v.stop)) { v.amb = true; done(v, v.stop, how(v.stop), b.t) } else if (last) done(v, b.c, 'scaduto', b.t)
    }
    if (x.b.R !== null && x.n.R !== null && x.s.R !== null) { x.done = true; break }
  }
  return x
}
export function settleSignal(g, { bars = [], live = null, price = null, tf = g.tf || '5m', now = Date.now() } = {}) {
  if (g.outcome || !g.targets?.length) return g
  const sg = followOutcome({ ...g }, live ? [...bars, live] : bars, tf)
  if (live && sg.checkedT === live.t) { sg.checkedT = bars.length ? Math.max(g.checkedT || g.t, bars.at(-1).t) : g.checkedT } // la candela in corso si rilegge da chiusa
  if (sg.outcome || !(price > 0)) return sg
  if (sg.side * (price - sg.stop) <= 0) return Object.assign(sg, { outcome: 'stop', R: -1, endT: now })
  if (sg.side * (sg.targets[0].p - price) <= 0) return Object.assign(sg, { outcome: 'target', R: sg.rr, endT: now })
  if (now - sg.t >= OUTCOME_MAX) return followOutcome(sg, [{ t: Math.max(now - TF_MS[tf], (sg.checkedT || sg.t) + 1), h: price, l: price, c: price }], tf)
  return sg
}

// Regole dei titoli sorvegliati (comportamenti, voto minimo, avvisi facoltativi, disegni a mano)
export const WATCH_DEFAULTS = { tf: '5m', alerts: true, kinds: KIND_LIST, minGrade: 'B', onlyGood: false, range: false, sweep: false, cancel: false, closed: false, manual: [] } // closed: avvisi anche a borsa USA chiusa (solo azioni)
export function cleanWatch(x = {}, old0 = {}) {
  // righe salvate prima del 28/12/2026 (senza v) con le scelte di allora, tutti i voti e i range: di base ora avvisano solo i segnali con voto A e B
  const old = old0 && !(old0.v >= 2) ? { ...old0, minGrade: old0.minGrade === 'C' ? 'B' : old0.minGrade || 'B', range: false } : old0
  const w = { ...WATCH_DEFAULTS, ...old, ...x }
  const pos = v => Number.isFinite(+v) && +v > 0
  const manual = (Array.isArray(w.manual) ? w.manual : []).slice(0, 20).map(m => {
    const base = { id: /^m[a-z0-9]{1,20}$/.test(m?.id) ? m.id : `m${Math.random().toString(36).slice(2, 10)}`, at: pos(m?.at) ? +m.at : Date.now() }
    if (m?.type === 'level' && pos(m.p)) return { ...base, type: 'level', p: +m.p }
    if (m?.type === 'range' && pos(m.top) && pos(m.bottom) && +m.top > +m.bottom) return { ...base, type: 'range', top: +m.top, bottom: +m.bottom, from: pos(m.from) ? +m.from : base.at }
    return null
  }).filter(Boolean)
  return {
    tf: LIQ_TF, alerts: w.alerts !== false, kinds: KIND_LIST.filter(k => (w.kinds || []).includes(k)), minGrade: GRADES.includes(w.minGrade) ? w.minGrade : 'B',
    onlyGood: w.onlyGood === true, range: w.range === true, sweep: w.sweep === true, cancel: w.cancel === true, closed: w.closed === true, manual, v: 2, since: old.since || Date.now(),
  }
}
// Segnale valido per l'automatico: filtri delle Regole e un lato suggerito. «Aspetta il retest» non entra mai; «meglio stare fuori» solo
// se hai allargato tu i filtri (voto C o anche i non convenienti): allora vale il lato del segnale
export const autoWants = (s, g) => (!s.autoPerps || s.autoPerps.includes(g.symbol)) && s.autoKinds.includes(g.kind) && gradeAtLeast(g.grade, s.autoGrade) && (!s.autoGood || g.good)
  && (g.advice === (g.side > 0 ? 'long' : 'short') || (g.advice === 'fuori' && (!s.autoGood || s.autoGrade === 'C')))
// shut = azione USA a borsa chiusa
// Perché un segnale non avvisa: elenco vuoto = avvisa. Gli stessi motivi si salvano nel segnale (`nt`) e si vedono nella pagina
export const muteWhy = (w, sg, shut = false) => (!w ? ['off'] : [!w.alerts && 'off', shut && !w.closed && 'chiusa', !w.kinds.includes(sg.kind) && 'tipo', !gradeAtLeast(sg.grade, w.minGrade) && 'voto', w.onlyGood && !sg.good && 'rr'].filter(Boolean))
export const wantsSignal = (w, sg, shut = false) => !muteWhy(w, sg, shut).length
