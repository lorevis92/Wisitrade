// Pannello unico dell'app: sale dal basso sul telefono, finestra al centro sul computer. Si chiude trascinando in basso la
// maniglia, toccando fuori, con Esc o con Indietro. onClose può restituire false per restare aperto (ordine in invio).
//  see  = altezza limitata: sopra resta visibile la pagina (le candele del segnale)
//  step = passo mostrato: quando cambia si riparte dall'alto
//  peek = ridotto a una riga mentre si tocca il grafico (il contenuto resta montato)
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon.jsx'
import { useBackClose } from '../lib/backClose.js'

export default function Sheet({ title, sub, onClose, onBack = null, see = false, peek = null, wide = false, step = '', children }) {
  const panel = useRef(null), body = useRef(null), drag = useRef(null)
  const [out, setOut] = useState(false)
  const done = useRef(onClose); done.current = onClose
  const gone = useRef(false)
  const back = useRef(onBack); back.current = onBack
  useBackClose(true, () => done.current())
  // chiusura con una breve discesa; se chi l'ha aperto rifiuta, il pannello torna su
  const close = () => {
    if (gone.current) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    gone.current = true
    const end = () => { if (done.current() === false) { gone.current = false; setOut(false); if (panel.current) panel.current.style.transform = '' } }
    if (still) return end()
    setOut(true); setTimeout(end, 170)
  }
  const esc = useRef(close); esc.current = () => (back.current ? back.current() : close())
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') { e.stopPropagation(); esc.current() } }
    const was = document.activeElement
    window.addEventListener('keydown', k)
    panel.current?.focus({ preventScroll: true })
    return () => { window.removeEventListener('keydown', k); was?.focus?.({ preventScroll: true }) }
  }, [])
  useEffect(() => {
    if (peek || see) return
    const o = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = o }
  }, [!!peek, see])

  // trascinamento: dalla maniglia sempre, dal contenuto solo se è già in cima
  const down = e => {
    if (peek || e.pointerType === 'mouse' && e.button) return
    drag.current = { y: e.clientY, t: Date.now(), dy: 0, on: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const move = e => {
    const d = drag.current
    if (!d) return
    d.dy = Math.max(0, e.clientY - d.y)
    if (d.dy > 4) { d.on = true; panel.current.style.transition = 'none'; panel.current.style.transform = `translateY(${d.dy}px)` }
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    if (!d?.on) return
    panel.current.style.transition = ''
    if (d.dy > 90 || d.dy / Math.max(1, Date.now() - d.t) > 0.6) close()
    else panel.current.style.transform = ''
  }
  // dal contenuto si usano gli eventi del dito, così lo scorrimento normale resta del browser
  useEffect(() => {
    const el = body.current
    let s = null
    const ts = e => { s = el.scrollTop <= 0 && e.touches.length === 1 && !e.target.closest('input,select,textarea,.chart.is-active,.chart-host,.table-wrap') ? { y: e.touches[0].clientY, x: e.touches[0].clientX, t: Date.now(), on: false } : null }
    const tm = e => {
      if (!s) return
      const dy = e.touches[0].clientY - s.y, dx = Math.abs(e.touches[0].clientX - s.x)
      if (!s.on) { if (dy < -4 || dx > 12) { s = null; return } if (dy < 10) return; s.on = true }
      if (e.cancelable) e.preventDefault()
      s.dy = Math.max(0, dy); panel.current.style.transition = 'none'; panel.current.style.transform = `translateY(${s.dy}px)`
    }
    const te = () => {
      if (!s?.on) { s = null; return }
      panel.current.style.transition = ''
      if (s.dy > 110 || s.dy / Math.max(1, Date.now() - s.t) > 0.6) esc.close(); else panel.current.style.transform = ''
      s = null
    }
    el.addEventListener('touchstart', ts, { passive: true }); el.addEventListener('touchmove', tm, { passive: false }); el.addEventListener('touchend', te); el.addEventListener('touchcancel', te)
    return () => { el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); el.removeEventListener('touchend', te); el.removeEventListener('touchcancel', te) }
  }, [])
  esc.close = close
  useEffect(() => { body.current.scrollTop = 0 }, [step]) // ogni passaggio si legge dall'inizio

  return createPortal(
    <div className={`sheet-bg ${see ? 'see' : ''} ${peek ? 'peek' : ''} ${out ? 'out' : ''}`}>
      {!peek && <div className="sheet-scrim" onClick={close} />}
      {peek && <div className="sheet-peek" role="status">{peek}</div>}
      <section ref={panel} className={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal={!peek} aria-label={typeof title === 'string' ? title : undefined} tabIndex={-1} hidden={!!peek}>
        <div className="sheet-grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><i /></div>
        <header className="sheet-head">
          {onBack && <button className="icon-btn" onClick={onBack} aria-label="Indietro"><Icon name="back" /></button>}
          <div className="sheet-title"><h2>{title}</h2>{sub && <div className="note">{sub}</div>}</div>
          <button className="icon-btn" onClick={close} aria-label="Chiudi"><Icon name="close" /></button>
        </header>
        <div ref={body} className="sheet-body">{children}</div>
      </section>
    </div>,
    document.body,
  )
}
