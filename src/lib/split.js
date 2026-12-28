// Altezze del pannello sotto il grafico (Sheet con see): ridotto, metà, quasi intero. Tutto in pixel.
export const CHART_MIN = 168 // il grafico non scende mai sotto: ci stanno candele ed etichette
// H = altezza visibile, top = barra in alto, min = titolo, risultato e pulsante
export function stops(H, top, min) {
  const max = Math.max(min, H - top - CHART_MIN)
  return { min, mid: Math.min(max, Math.max(min, Math.round(H * 0.5))), max }
}
// Dito lasciato: h = altezza in quel momento, v = velocità in px/ms (positiva = verso il basso). Restituisce l'altezza nuova o 'close'
export function settle(h, v, s) {
  if (h < s.min * 0.6 || (v > 0.5 && h < s.min + 6)) return 'close'
  const goal = h - v * 160
  return ['min', 'mid', 'max'].reduce((a, k) => (Math.abs(s[k] - goal) < Math.abs(s[a] - goal) ? k : a), 'min')
}
