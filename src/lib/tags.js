// Etichette sul bordo destro del grafico che non si sovrappongono mai. Il riquadro del prezzo (con il conto alla rovescia) sta fermo;
// le altre si spostano sopra o sotto nell'ordine dei prezzi. Chi è fuori scala resta sul bordo con una freccia.
// items = [{ id, y }], block = { top, bottom } o null, H = altezza. Restituisce { id: { y, out } }
export const TAG_H = 21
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
