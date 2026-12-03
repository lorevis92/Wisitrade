// Ordine vero dei segnali dell'apertura (docs/reale-vs-simulazione.md): dati al secondo delle 9:30–9:35 di New York.
// Usato dalla Simulazione (shared/engine.js, opzione orderData) e dal confronto serale; il Reale non li usa.
//
// Registro compatto di un titolo in un giorno, dagli scambi pubblici (secondi dalle 9:30:00):
//   f  = [secondo, prezzo] del primo scambio
//   up = [[secondo, prezzo], ...] nuovi massimi dal primo scambio (prezzi crescenti)
//   dn = [[secondo, prezzo], ...] nuovi minimi dal primo scambio (prezzi decrescenti)
//   ex = per ognuno dei 5 minuti [secondo del massimo, secondo del minimo] (null se nel minuto non ci sono scambi)
// Così si sa in che secondo il prezzo ha superato una soglia qualunque e, dentro una candela, se è venuto prima il massimo o il minimo.
export const SECS_MIN = 5 // minuti registrati dalle 9:30
export const SECS_FROM = 570 // 9:30 di New York (minuti dalla mezzanotte)

export function secsRecord(trades, t0) {
  const T = trades.filter(x => x.ts >= t0 && x.ts < t0 + SECS_MIN * 60000 && x.px > 0).sort((a, b) => a.ts - b.ts)
  if (!T.length) return null
  const sec = x => Math.floor((x.ts - t0) / 1000)
  const f = [sec(T[0]), T[0].px], up = [f], dn = [f]
  const ex = Array.from({ length: SECS_MIN }, () => null), hi = [], lo = []
  for (const x of T) {
    if (x.px > up.at(-1)[1]) up.push([sec(x), x.px])
    if (x.px < dn.at(-1)[1]) dn.push([sec(x), x.px])
    const m = Math.floor(sec(x) / 60)
    if (!ex[m]) { ex[m] = [sec(x), sec(x)]; hi[m] = x.px; lo[m] = x.px; continue }
    if (x.px > hi[m]) { hi[m] = x.px; ex[m][0] = sec(x) }
    if (x.px < lo[m]) { lo[m] = x.px; ex[m][1] = sec(x) }
  }
  return { f, up: up.slice(1), dn: dn.slice(1), ex }
}

// Secondo (dalle 9:30:00) in cui il prezzo arriva alla soglia level dalla parte side, o null se non ci arriva entro le 9:35
export function crossSec(rec, side, level) {
  if (!rec?.f) return null
  if (side > 0 ? rec.f[1] >= level : rec.f[1] <= level) return rec.f[0]
  const x = (side > 0 ? rec.up : rec.dn).find(r => (side > 0 ? r[1] >= level : r[1] <= level))
  return x ? x[0] : null
}

// Massimo prima del minimo in quel minuto (true/false), o null se non si sa
export function highFirst(rec, minute) {
  const e = rec?.ex?.[minute - SECS_FROM]
  if (!e || e[0] === null || e[1] === null || e[0] === e[1]) return null
  return e[0] < e[1]
}
