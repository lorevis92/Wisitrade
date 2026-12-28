// Pagina ferma sotto grafico e pannello (pannello diviso o tutto schermo): non scorre e non si ingrandisce con due dita. Il contatore
// serve perché le due cose possono essere aperte insieme. Lo stile è in html.is-split (src/styles.css).
let n = 0
const two = e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault() }, no = e => e.preventDefault()
export function lockPage() {
  const el = document.documentElement
  if (n++ === 0) {
    el.classList.add('is-split')
    document.addEventListener('touchmove', two, { passive: false })
    document.addEventListener('gesturestart', no, { passive: false }) // iPhone
  }
  let on = true
  return () => {
    if (!on) return
    on = false
    if (--n > 0) return
    el.classList.remove('is-split')
    document.removeEventListener('touchmove', two); document.removeEventListener('gesturestart', no)
  }
}
