// Preferenze salvate solo nel browser (nessun account).
const KEY = 'wisitrade:'

export function load(name, fallback) {
  try {
    const v = localStorage.getItem(KEY + name)
    return v === null ? fallback : JSON.parse(v)
  } catch { return fallback }
}

export function save(name, value) {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)) } catch { /* storage non disponibile */ }
}
