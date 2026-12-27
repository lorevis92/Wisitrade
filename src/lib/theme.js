// Colori e caratteri per ciò che non legge il CSS (grafici, sfera, disegni). Stessi valori dei token in src/styles.css.
export const C = {
  ink: '#06070B', panel: '#0E1016', gold: '#C8A96A', goldLight: '#EBD39A', long: '#19E6D0', short: '#FF4F7B',
  ivory: '#EDEAE2', muted: '#8A8F9C', slate: '#8A96AA', warn: '#F0A63A', mine: '#B59CFF', axis: '#7C818E',
}
export const FONT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
export const FONT_DISPLAY = 'Impact, Anton, "Haettenschweiler", "Arial Narrow Bold", system-ui, sans-serif'
export const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})` }
