import { createContext, lazy, Suspense, useContext, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Navbar, Footer } from './components/Layout.jsx'
import Settings from './pages/Settings.jsx'
import Strategy from './pages/Strategy.jsx'
// Sezione Liquidità, separata da Apertura USA: si scarica solo quando si apre
const Liquidity = lazy(() => import('./pages/Liquidity.jsx'))
import { registerSW, ensurePush } from './lib/push.js'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

// L'app si apre sulla strategia Apertura USA ("/" e "/strategia", usato dalle notifiche). /liquidita è la sezione Liquidità.
export default function App() {
  const [pushOn, setPushOn] = useState(false), [pushErr, setPushErr] = useState(null)

  // iscrizione alle notifiche controllata e, se serve, rifatta a ogni apertura
  useEffect(() => { registerSW().then(ensurePush).then(setPushOn).catch(e => setPushErr(`Notifiche: ${e.message}`)) }, [])

  return (
    <Ctx.Provider value={{ pushOn, setPushOn, pushErr, setPushErr }}>
      <BrowserRouter>
        <Navbar pushOn={pushOn} />
        <main className="wrap">
          <Routes>
            <Route path="/impostazioni" element={<Settings />} />
            <Route path="/liquidita" element={<Suspense fallback={<div className="card empty">Apro la sezione…</div>}><Liquidity /></Suspense>} />
            <Route path="*" element={<Strategy />} />
          </Routes>
        </main>
        <Footer />
      </BrowserRouter>
    </Ctx.Provider>
  )
}
