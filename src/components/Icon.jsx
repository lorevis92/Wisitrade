// Icone a tratto dell'app
const P = {
  chart: 'M4 19h16 M7 15l4-5 3 3 5-7', drop: 'M12 3.5c3.6 4.2 5.6 7.2 5.6 10a5.6 5.6 0 0 1-11.2 0c0-2.8 2-5.8 5.6-10z', gear: 'M4 7h9 M17 7h3 M15 5v4 M4 17h3 M11 17h9 M9 15v4',
  close: 'M6 6l12 12 M18 6L6 18', back: 'M15 5l-7 7 7 7', expand: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5', shrink: 'M9 4v5H4 M15 4v5h5 M9 20v-5H4 M15 20v-5h5', chevron: 'M9 6l6 6-6 6',
}
export default function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name].split(' M').map((d, i) => <path key={i} d={(i ? 'M' : '') + d} />)}
    </svg>
  )
}
