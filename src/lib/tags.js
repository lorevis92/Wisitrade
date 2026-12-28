// Etichette sul bordo destro del grafico che non si sovrappongono mai. Il riquadro del prezzo (con il conto alla rovescia) sta fermo;
// le altre si spostano sopra o sotto nell'ordine dei prezzi. Chi è fuori scala resta sul bordo con una freccia.
// items = [{ id, y }], block = { top, bottom } o null, H = altezza. Restituisce { id: { y, out } }
import { C } from './theme.js'
import { bePrice } from '../../shared/liquidity.js'

export const TAG_H = 21
// quante etichette ci stanno sopra e sotto il riquadro del prezzo
export const roomFor = (block, H, h = TAG_H) => (block ? Math.floor(Math.max(0, block.top) / h) + Math.floor(Math.max(0, H - block.bottom) / h) : Math.floor(H / h))
// riquadro del prezzo: al suo posto, o sul bordo se il prezzo è fuori dalla vista
export const priceBlock = (y, H, under = 27) => (y === null ? null : y <= 0 ? { top: 0, bottom: 21 } : y >= H ? { top: H - 21, bottom: H } : { top: y - 10, bottom: y + under })

// Liquidazione vicina: entro l'1,5% dal prezzo o tre volte la distanza dello stop
const near = (x, px) => x.liq > 0 && px > 0 && (Math.abs(px - x.liq) / px < 0.015 || Math.abs(px - x.liq) < 3 * Math.abs(x.entry - x.stop))
const ENTRY = p => ({ id: 'entry', name: 'Entrata', price: p, color: C.ivory, dash: true }), BE = p => ({ id: 'be', name: 'Pareggio', price: p, color: C.gold, dash: true }), LIQ = p => ({ id: 'liq', name: 'Liquidazione', price: p, color: C.warn })
const STOP = (p, name = 'Stop', drag = false) => ({ id: 'stop', name, price: p, color: C.short, width: 2, drag })
// Linee con nome e prezzo della sezione Liquidità, uguali in Prova e Reale; la prima è la più importante (se il grafico è bassissimo si tengono le prime).
//  sig = segnale guardato · order = { entry, stop, be, liq, target } in preparazione (target solo se chiude davvero o scelto da me)
//  pos = { side, entry, stop, be, rise, liq, target, ref } posizione aperta su questo titolo; ref = il target è solo un riferimento
//  stopName, drag = etichetta dello stop della posizione · draft = disegno in corso
export function lineTags({ sig = null, order = null, pos = null, px = null, stopName = 'Stop', drag = false, draft = null }) {
  const out = []
  if (order) out.push(STOP(order.stop), ENTRY(order.entry), BE(order.be), ...(near(order, px) ? [LIQ(order.liq)] : []), ...(order.target > 0 ? [{ id: 'target', name: 'Target', price: order.target, color: C.long }] : []))
  else if (sig) {
    // con un segnale davanti, della posizione resta solo il suo stop: si può sempre vedere e spostare
    if (pos) out.push({ ...STOP(pos.stop, stopName === 'Stop' ? 'Tuo stop' : stopName, drag), id: 'stop' })
    out.push({ ...STOP(sig.stop, pos ? 'Stop segnale' : 'Stop'), id: 'sstop' }, ENTRY(sig.entry), { id: 'target', name: 'Target', price: sig.targets?.[0]?.p, color: C.long }, BE(bePrice(sig.side, sig.entry)))
  } else if (pos) out.push(STOP(pos.stop, stopName, drag), ENTRY(pos.entry), BE(pos.be), ...(pos.rise > 0 ? [{ id: 'rise', name: pos.side > 0 ? 'Stop sale' : 'Stop scende', price: pos.rise, color: C.goldLight, dash: true }] : []), ...(near(pos, px) ? [LIQ(pos.liq)] : []), ...(pos.target > 0 ? [{ id: 'target', name: pos.ref ? 'Target riferimento' : 'Target', price: pos.target, color: C.long, dash: !!pos.ref }] : []))
  if (draft) for (const [k, name] of [['top', 'Bordo alto'], ['bottom', 'Bordo basso'], ['p', 'Livello']]) out.push({ id: `d-${k}`, name, price: draft[k], color: C.mine })
  return out.filter(t => t.price > 0)
}
export function layoutTags(items, block, H, h = TAG_H) {
  const list = items.map(x => ({ ...x, out: x.y < 0 ? 'up' : x.y > H ? 'down' : null, y: Math.max(h / 2, Math.min(H - h / 2, x.y)), y0: x.y })).sort((a, b) => a.y0 - b.y0)
  const b = block ? { top: Math.max(0, block.top), bottom: Math.min(H, block.bottom) } : null, mid = b ? (block.top + block.bottom) / 2 : Infinity
  const up = list.filter(x => x.y0 < mid), low = list.filter(x => x.y0 >= mid), topEnd = b ? b.top : H
  // se da una parte non ci stanno, la più vicina al prezzo passa dall'altra
  if (b) {
    while (up.length * h > b.top && (low.length + 1) * h <= H - b.bottom) low.unshift(up.pop())
    while (low.length * h > H - b.bottom && (up.length + 1) * h <= b.top) up.push(low.shift())
  }
  const place = (l, from, to) => {
    let edge = to
    for (let i = l.length - 1; i >= 0; i--) { l[i].y = Math.min(l[i].y, edge - h / 2); edge = l[i].y - h / 2 }
    edge = from
    for (const x of l) { x.y = Math.max(x.y, edge + h / 2); edge = x.y + h / 2 }
  }
  place(up, 0, topEnd); if (b) place(low, b.bottom, H)
  return Object.fromEntries([...up, ...low].map(x => [x.id, { y: x.y, out: x.out }]))
}
