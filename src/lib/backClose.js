// Tasto Indietro del telefono sulle schermate aperte sopra la pagina (pannelli, passi di un pannello, grafico a tutto schermo):
// ognuna aggiunge un passo alla cronologia e Indietro chiude la più recente, una alla volta. Chiusa in altro modo, il passo si
// toglie da solo. Lo stato copiato conserva quello del router (stesso indirizzo).
import { useEffect, useRef } from 'react'

const stack = [] // schermate aperte, dalla prima all'ultima: { close }
let pending = false // history.go() chiamato e non ancora arrivato
const layer = () => window.history.state?.layer || 0

function sync() {
  if (pending) return
  const have = layer(), want = stack.length
  for (let i = have + 1; i <= want; i++) window.history.pushState({ ...(window.history.state || {}), layer: i }, '')
  if (have > want) { pending = true; window.history.go(want - have) }
}
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (pending) { pending = false; sync(); return }
    // close() che restituisce false = non si può chiudere adesso (ordine in invio): la schermata resta e il passo si rimette
    while (stack.length > layer()) { const e = stack.at(-1); if (e.close() === false) break; const i = stack.indexOf(e); if (i >= 0) stack.splice(i, 1) }
    setTimeout(sync)
  })
}

export function useBackClose(open, onClose) {
  const fn = useRef(onClose)
  fn.current = onClose
  useEffect(() => {
    if (!open) return
    const e = { close: () => fn.current?.() }
    stack.push(e)
    setTimeout(sync)
    return () => { const i = stack.indexOf(e); if (i >= 0) stack.splice(i, 1); setTimeout(sync) }
  }, [open])
}
