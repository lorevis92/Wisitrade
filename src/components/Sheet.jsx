// Pannello unico dell'app: sale dal basso sul telefono, finestra al centro sul computer. Si chiude trascinando in basso la
// maniglia, toccando fuori, con Esc o con Indietro. onClose può restituire false per restare aperto (ordine in invio).
//  see  = schermo diviso (Liquidità): sopra il grafico resta utilizzabile, sotto il pannello scorre solo dentro di sé. Nessun velo: toccare
//         il grafico non chiude. Tre altezze dalla maniglia (lib/split.js), scritte in --see: il grafico prende lo spazio che resta.
//         Da ridotto si vede quello che il contenuto mette in <Mini> (risultato e pulsante principale)
//  step = passo mostrato: quando cambia si riparte dall'alto
//  peek = ridotto a una riga mentre si tocca il grafico (il contenuto resta montato)
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon.jsx'
import { useBackClose } from '../lib/backClose.js'
import { lockPage } from '../lib/lock.js'
import { stops, settle } from '../lib/split.js'

const Slot = createContext(null)
// Riga del pannello ridotto: children = nodo, o funzione che riceve open() per riaprirlo a metà
export function Mini({ children }) {
  const s = useContext(Slot)
  return s?.el ? createPortal(typeof children === 'function' ? children(s.open) : children, s.el) : null
}
const PEEK = 84

export default function Sheet({ title, sub, onClose, onBack = null, see = false, peek = null, wide = false, step = '', children }) {
  const panel = useRef(null), body = useRef(null), drag = useRef(null)
  const [out, setOut] = useState(false)
  const done = useRef(onClose); done.current = onClose
  const gone = useRef(false)
  const [size, setSize] = useState('mid'), [slot, setSlot] = useState(null), mini = useRef(null), setMini = useCallback(el => { mini.current = el; setSlot(el) }, []), split = useRef({ h: 0, live: false, size: 'mid', peek: false })
  const back = useRef(onBack); back.current = onBack
  useBackClose(true, () => done.current())
  // chiusura con una breve discesa; se chi l'ha aperto rifiuta, il pannello torna su
  const close = () => {
    if (gone.current) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    gone.current = true
    const end = () => { if (done.current() === false) { gone.current = false; setOut(false); if (panel.current) panel.current.style.transform = ''; if (see) split.current.fit?.() } }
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
    if (see) return lockPage()
    if (peek) return
    const o = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = o }
  }, [!!peek, see])

  // ---------- schermo diviso ----------
  Object.assign(split.current, { size, peek: !!peek })
  useLayoutEffect(() => {
    if (!see) return
    const root = document.documentElement, S = split.current, vv = window.visualViewport
    // spazio vero: con la tastiera aperta il pannello sta sopra la tastiera
    S.box = () => { const kb = vv && vv.scale < 1.01 ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0; return { kb: kb > 80 ? kb : 0, gap: matchMedia('(min-width: 860px)').matches ? 20 : 0 } }
    S.stops = () => {
      const { kb, gap } = S.box(), top = document.querySelector('.chart.is-full') ? 0 : Math.max(0, document.querySelector('.nav')?.getBoundingClientRect().bottom || 0)
      root.style.setProperty('--split-top', `${top}px`)
      return stops(window.innerHeight - kb - gap, top, [...panel.current.children].reduce((h, el) => h + (el === body.current ? 0 : el.offsetHeight), 0))
    }
    S.put = (h, live = false) => {
      const { kb, gap } = S.box(), min = S.stops().min
      S.h = h
      root.classList.toggle('is-pulling', live)
      root.style.setProperty('--see', `${Math.round((S.peek ? PEEK : h) + kb + gap)}px`)
      panel.current.style.setProperty('--sh', `${Math.round(Math.max(h, min))}px`)
      panel.current.style.transform = h < min ? `translateY(${Math.round(min - h)}px)` : ''
      panel.current.parentElement.style.setProperty('--kb', `${kb}px`)
    }
    S.fit = () => { if (!S.live && !gone.current) { root.dataset.split = S.size; S.put(S.stops()[S.size]) } }
    const onSize = () => { S.fit(); const f = document.activeElement; if (S.box().kb && panel.current?.contains(f)) f.scrollIntoView({ block: 'center' }) }
    const ro = new ResizeObserver(S.fit)
    ro.observe(mini.current); window.addEventListener('resize', onSize); vv?.addEventListener('resize', onSize)
    return () => { ro.disconnect(); window.removeEventListener('resize', onSize); vv?.removeEventListener('resize', onSize); root.classList.remove('is-pulling'); delete root.dataset.split; for (const k of ['--see', '--split-top']) root.style.removeProperty(k) }
  }, [see])
  useLayoutEffect(() => { if (see) split.current.fit() }, [see, size, !!peek])
  useEffect(() => { if (see) setSize(s => (s === 'min' ? 'mid' : s)) }, [step]) // un passo nuovo si legge: mai una conferma nascosta
  const pull = e => {
    if (e.button || e.target.closest('header button')) return
    drag.current = { y: e.clientY, h: split.current.h, at: e.clientY, t: e.timeStamp, v: 0, on: false, grab: !!e.target.closest('.sheet-grab') }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const pulling = e => {
    const d = drag.current, S = split.current
    if (!d) return
    if (!d.on && Math.abs(e.clientY - d.y) < 5) return
    d.on = S.live = true
    const dt = e.timeStamp - d.t
    if (dt > 0) { d.v = 0.6 * (e.clientY - d.at) / dt + 0.4 * d.v; d.at = e.clientY; d.t = e.timeStamp }
    const s = S.stops(), h = Math.min(s.max, d.h - (e.clientY - d.y))
    if (h > s.min + 24 && size === 'min') setSize('mid')
    S.put(h, true)
  }
  const pulled = e => {
    const d = drag.current, S = split.current
    drag.current = null
    if (!d) return
    S.live = false
    if (!d.on) { if (d.grab) setSize(s => (s === 'mid' ? 'max' : 'mid')); return } // un tocco sulla maniglia cambia altezza
    const s = S.stops(), to = settle(S.h, e.timeStamp - d.t > 120 ? 0 : d.v, s)
    document.documentElement.classList.remove('is-pulling')
    if (to === 'close') return close()
    S.size = to; setSize(to); S.fit()
  }
  const hold = see ? { onPointerDown: pull, onPointerMove: pulling, onPointerUp: pulled, onPointerCancel: pulled } : {}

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
    if (see) return // schermo diviso: il contenuto scorre soltanto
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
      {!peek && !see && <div className="sheet-scrim" onClick={close} />}
      {peek && <div className="sheet-peek" role="status">{peek}</div>}
      <section ref={panel} className={`sheet ${wide ? 'wide' : ''} ${see ? `at-${size}` : ''}`} role="dialog" aria-modal={!peek && !see} aria-label={typeof title === 'string' ? title : undefined} tabIndex={-1} hidden={!!peek && !see} inert={peek && see ? '' : undefined}>
        {see ? <button type="button" className="sheet-grab" {...hold} onClick={e => { if (!e.detail) setSize(s => (s === 'mid' ? 'max' : 'mid')) }} aria-label="Altezza del pannello: trascina o tocca"><i /></button>
          : <div className="sheet-grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><i /></div>}
        <header className="sheet-head" {...hold}>
          {onBack && <button className="icon-btn" onClick={onBack} aria-label="Indietro"><Icon name="back" /></button>}
          <div className="sheet-title"><h2>{title}</h2>{sub && <div className="note">{sub}</div>}</div>
          <button className="icon-btn" onClick={close} aria-label="Chiudi"><Icon name="close" /></button>
        </header>
        {see && <div ref={setMini} className="sheet-mini" inert={size === 'min' ? undefined : ''} />}
        <div ref={body} className="sheet-body"><Slot.Provider value={see ? { el: slot, open: () => setSize('mid') } : null}>{children}</Slot.Provider></div>
      </section>
    </div>,
    document.body,
  )
}
