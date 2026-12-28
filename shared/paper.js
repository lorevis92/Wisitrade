// «Prova» di Liquidità: conto finto da 2000 USDT su BTC. Qui stanno tutti i calcoli (entrata, stop, funding, liquidazione, statistiche),
// usati dal server (server/liquidity-paper.js) e dalla pagina (src/components/LiqProva.jsx). Nessuna rete, nessun ordine.
// Regole dell'uscita: le stesse del Reale (followStep, bePrice in shared/liquidity.js), senza target e quindi senza la stretta finale.
import { FEE, SLIP, CASHBACK, bePrice, followStep, exitPhase } from './liquidity.js'
import { liqPriceOf, tierFor } from './opening.js'

export const PAPER_START = 2000
export const LIQ_FEE = 0.1          // commissione di liquidazione stimata, come nel Reale
export const GAP_MS = 15000         // controllo fermo da più di tanto: si recupera con le candele da 1 minuto, al peggio
export const GHOST_MS = 7 * 864e5   // «come sarebbe finita»: si segue al massimo una settimana
const M1 = 60000, f = FEE / 100

export const fillIn = (side, price, slip = SLIP) => price * (1 + side * slip / 100)
export const fillOut = (side, price, slip = SLIP) => price * (1 - side * slip / 100)
export const roundP = (x, dec) => Number(x.toFixed(dec))
// risultato netto se si uscisse a questo prezzo (slittamento, commissioni dei due lati e funding compresi)
export function netAt(t, px, slip = t.slip) {
  const out = fillOut(t.side, px, slip)
  return t.side * (out - t.entry) * t.qty - t.feeIn - out * t.qty * f + (t.fund || 0)
}

// Tutti i numeri prima di entrare. m = { price, stop, balance, riskPct, tiers, maxLev, basePrecision, minQty, slip }
export function paperQuote({ side, lev, margin }, m) {
  const { price, stop } = m, blocks = [], entry = fillIn(side, price), out = fillOut(side, stop, m.slip)
  const okStop = side * (price - stop) > 0, unit = side * (entry - out) + (entry + out) * f
  if (!okStop) blocks.push(`Lo stop deve stare ${side > 0 ? 'sotto' : 'sopra'} il prezzo`)
  if (!(lev >= 1)) blocks.push('Leva non valida')
  const L = Math.max(1, Math.round(lev) || 1), k = 10 ** m.basePrecision
  // margine per rischiare la percentuale scelta del saldo, mai più di quello che ci sta
  const room = m.balance / (1 / L + f) / L, risk = m.balance * m.riskPct / 100
  const advice = okStop ? Math.max(0, Math.floor(Math.min(risk / unit * entry / L, room) * 100) / 100) : null
  const mg = margin > 0 ? margin : advice || 0, qty = Math.floor(mg * L / entry * k + 1e-9) / k, notional = qty * entry, used = notional / L, feeIn = notional * f
  if (qty <= 0 || qty < (m.minQty || 0)) blocks.push(`Margine sotto il minimo di Bitunix: servono circa ${(Math.ceil((m.minQty || 1 / k) * entry / L * 100) / 100).toFixed(2)} USDT a ${L}x`)
  const tier = tierFor({ tiers: m.tiers, maxLev: m.maxLev }, notional), maxLev = tier?.maxLev || m.maxLev || null
  if (maxLev && L > maxLev) blocks.push(`Leva ${L}x oltre il massimo di Bitunix (${maxLev}x)`)
  if (used + feeIn > m.balance + 1e-6) blocks.push('Il margine non sta nel saldo della Prova')
  const liq = qty > 0 ? liqPriceOf({ side, entry, qty, margin: used }, tier?.mmr ?? 0.01, LIQ_FEE) : null
  if (okStop && liq && side * (stop - liq) <= 0) blocks.push('Lo stop è oltre la liquidazione: abbassa la leva')
  const loss = qty * unit
  return { side, lev: L, entry, stop, qty, notional, margin: used, advice, feeIn, fees: feeIn + qty * out * f, liq, loss, lossPct: m.balance > 0 ? loss / m.balance * 100 : null, be: bePrice(side, entry, FEE, m.slip), maxLev, over: risk > 0 && loss > risk * 1.05, blocks }
}

// Posizione nuova da un conto dei numeri. bar = candela da 1 minuto in corso all'entrata: quello che è successo prima non conta
export function paperOpen(q, { id, now, rule, dec, slip, bar, src, sig = null, why = null }) {
  const t = { id, side: q.side, lev: q.lev, qty: q.qty, margin: q.margin, entry: q.entry, stop: q.stop, stop0: q.stop, why, liq: q.liq, be: q.be, slip, rule, dec, feeIn: q.feeIn, fund: 0, fundT: now,
    openedAt: now, at: now, bar: { t: bar.t, h: bar.h, l: bar.l }, auto: { on: false, best: null, stop: q.stop }, manual: null, moves: [], moved: 0, widened: false, beAt: null, maxP: q.entry, src, sig, gaps: 0 }
  t.risk = -netAt(t, t.stop0)
  return t
}

const HOW = { attesa: 'stop', pareggio: 'pareggio', segue: 'seguito' }
export const HOW_NAME = { stop: 'Stop', pareggio: 'Pareggio', seguito: 'Seguito', me: 'Chiuso da me', liquidato: 'Liquidato', scaduto: 'Non concluso' }
export const paperPhase = t => exitPhase({ side: t.side, stop: t.stop, be: t.be })

// Trade chiuso, in forma da storico. px = prezzo che ha fatto scattare l'uscita, prima dello slittamento
export function paperClose(t, px, how, at, slip = t.slip) {
  let exit = fillOut(t.side, px, slip), feeOut = exit * t.qty * f, liqd = how === 'liquidato'
  if (!liqd && t.liq && t.side * (exit - t.liq) <= 0) liqd = true
  const gross0 = t.side * ((liqd ? t.liq : exit) - t.entry) * t.qty
  // liquidato: si perde tutto il margine; quello che resta oltre la perdita di prezzo va in costi di liquidazione
  if (liqd) { exit = t.liq; feeOut = Math.max(0, t.margin + gross0) }
  const fees = t.feeIn + feeOut, pnl = gross0 - fees + t.fund
  return { id: t.id, side: t.side, lev: t.lev, qty: t.qty, margin: t.margin, entry: t.entry, exit, stop0: t.stop0, stop: t.stop, how: liqd ? 'liquidato' : how, openedAt: t.openedAt, closedAt: at,
    gross: gross0, fees, fund: t.fund, pnl, risk: t.risk, R: t.risk > 0 ? pnl / t.risk : null, cash: (t.feeIn + (liqd ? 0 : feeOut)) * CASHBACK / 100,
    src: t.src, sig: t.sig, moved: t.moved, widened: t.widened, be: !!t.beAt, maxP: t.maxP, maxGain: Math.max(0, netAt(t, t.maxP)), amb: !!t.amb, gaps: t.gaps }
}

// Stop automatico calcolato a questo prezzo; diventa quello vero solo se lo stop non è in mano a me
function follow(t, price, atr, now) {
  const { side, rule, dec } = t, r = followStep({ side, be: t.be, exit: rule }, t.auto, price, atr)
  t.auto.on = r.on; t.auto.best = r.best
  if (r.on && !t.beAt) t.beAt = now
  if (r.want !== null) {
    const k = 10 ** dec, w = roundP(side > 0 ? Math.ceil(r.want * k - 1e-6) / k : Math.floor(r.want * k + 1e-6) / k, dec) // arrotondato dal lato che protegge
    if (side * (w - t.auto.stop) / price * 100 >= rule.stopStep) t.auto.stop = w
  }
  if (!t.manual) t.stop = t.auto.stop
}
function payFunding(t, list, until) {
  for (const x of list) if (x.t > t.fundT && x.t <= until) { t.fund -= t.side * t.qty * x.mark * x.rate / 100; t.fundT = x.t }
}
// Fa avanzare la posizione (la modifica) con le candele da 1 minuto lette adesso, compresa quella in corso.
//  - normale: conta l'ultimo prezzo; massimi e minimi NUOVI rispetto alla lettura di prima dicono se lo stop è stato toccato tra due letture;
//  - gap (controllo rimasto fermo): ogni candela al peggio, prima lo stop e poi il guadagno, come nello storico dei segnali.
// atr = funzione(istante) → ATR in %. funding = [{ t, rate, mark }]. Restituisce il trade chiuso, o null.
export function paperStep(t, bars, { atr, funding = [], now, gap = now - t.at > GAP_MS }) {
  const { side } = t, list = bars.filter(b => b.t >= t.bar.t)
  if (gap) t.gaps++
  for (const b of list) {
    const same = b.t === t.bar.t, h = !same || b.h > t.bar.h ? b.h : null, l = !same || b.l < t.bar.l ? b.l : null, bad = side > 0 ? l : h, fav = side > 0 ? h : l
    const hit = p => bad !== null && side * (bad - p) <= 0, at = Math.min(now, gap ? b.t + M1 : now)
    payFunding(t, funding, b.t)
    if (!same && t.liq && side * (b.o - t.liq) <= 0) return paperClose(t, b.o, 'liquidato', at)
    if (hit(t.stop)) return paperClose(t, !same && side * (b.o - t.stop) < 0 ? b.o : t.stop, HOW[paperPhase(t)], at)
    if (fav !== null && side * (fav - t.maxP) > 0) t.maxP = fav
    if (gap && fav !== null) {
      const was = t.stop
      follow(t, fav, atr(b.t), at)
      if (t.stop !== was && hit(t.stop)) { t.amb = true; return paperClose(t, t.stop, HOW[paperPhase(t)], at) }
    }
    t.bar = { t: b.t, h: b.h, l: b.l }
  }
  const last = list.at(-1)
  if (!last) return null
  t.at = now
  payFunding(t, funding, now)
  if (side * (last.c - t.stop) <= 0) return paperClose(t, t.stop, HOW[paperPhase(t)], now)
  follow(t, last.c, atr(now), now)
  return null
}

// Stop trascinato da me: può anche allontanarsi, mai oltre il prezzo o la liquidazione. Restituisce il motivo se non si può
export function paperMove(t, p, price, now) {
  const stop = roundP(p, t.dec)
  if (!(stop > 0)) return 'Prezzo non valido'
  if (t.side * (price - stop) <= 0) return `Lo stop deve stare ${t.side > 0 ? 'sotto' : 'sopra'} il prezzo attuale`
  if (t.liq && t.side * (stop - t.liq) <= 0) return 'Lo stop sarebbe oltre la liquidazione'
  if (t.side * (stop - t.stop) < 0) t.widened = true
  t.moves = [...t.moves, { at: now, from: t.stop, to: stop }].slice(-30)
  t.moved++; t.manual = { at: now }; t.stop = stop
  return null
}
// Di nuovo automatico: vale il più favorevole tra il mio stop e quello calcolato
export function paperAuto(t, price, atr, now) {
  const { side } = t, mine = t.stop
  // il prezzo ha già passato lo stop calcolato: non si chiude per questo, il calcolo riparte da adesso
  if (side * (price - t.auto.stop) <= 0) t.auto = { on: false, best: null, stop: side * (price - t.stop0) > 0 ? t.stop0 : mine }
  follow(t, price, atr, now)
  if (side * (mine - t.auto.stop) > 0) t.auto.stop = mine
  t.manual = null; t.stop = t.auto.stop
}

// ---------- Statistiche ----------
export const EVEN_R = 0.1 // tra −0,1R e +0,1R è un pareggio
export const resultOf = t => (Math.abs(t.R ?? 0) <= EVEN_R ? 'pari' : t.pnl > 0 ? 'vinto' : 'perso')
const sum = (l, g) => l.reduce((a, x) => a + (g(x) || 0), 0)
export function paperGroup(l) {
  const n = l.length, pct = k => (n ? l.filter(t => resultOf(t) === k).length / n * 100 : null)
  return { n, net: sum(l, t => t.pnl), R: n ? sum(l, t => t.R) / n : null, win: pct('vinto'), even: pct('pari'), lose: pct('perso') }
}
export function paperStats(trades, start = PAPER_START) {
  const l = [...trades].sort((a, b) => a.closedAt - b.closedAt), curve = [{ t: l[0]?.openedAt ?? null, v: start }]
  let peak = start, dd = 0, ddPct = 0
  for (const t of l) {
    const v = curve.at(-1).v + t.pnl
    curve.push({ t: t.closedAt, v }); peak = Math.max(peak, v)
    if (peak - v > dd) dd = peak - v
    ddPct = Math.max(ddPct, (peak - v) / peak * 100)
  }
  const me = l.filter(t => t.how === 'me'), left = me.filter(t => t.ghost?.end)
  return {
    ...paperGroup(l), gross: sum(l, t => t.gross), fees: sum(l, t => t.fees), fund: sum(l, t => t.fund), cash: sum(l, t => t.cash), dd, ddPct, curve,
    groups: { sig: paperGroup(l.filter(t => t.src === 'segnale')), idea: paperGroup(l.filter(t => t.src !== 'segnale')), auto: paperGroup(l.filter(t => !t.moved)), hand: paperGroup(l.filter(t => t.moved)), me: paperGroup(me), stop: paperGroup(l.filter(t => t.how !== 'me')) },
    ghost: { n: left.length, wait: me.length - left.length, mine: sum(left, t => t.pnl), stop: sum(left, t => t.ghost.end.pnl) },
  }
}
