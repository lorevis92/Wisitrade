// Tabella leggibile senza scorrere di lato: sul telefono ogni riga diventa un blocco con il nome della colonna accanto al valore
// (preso dall'intestazione). className: '' = blocchi, 'fit' = poche colonne, resta tabella; 'trades' e 'days' hanno la loro forma.
import { useLayoutEffect, useRef } from 'react'

export default function Table({ className = '', children }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const heads = [...ref.current.querySelectorAll('thead th')].map(x => x.textContent)
    for (const tr of ref.current.querySelectorAll('tbody tr')) [...tr.cells].forEach((td, i) => { if (td.dataset.l !== heads[i]) td.dataset.l = heads[i] || '' })
  })
  return <div className="table-wrap"><table ref={ref} className={`tbl ${className}`}>{children}</table></div>
}
