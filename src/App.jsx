import { createContext, useContext, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Navbar, Footer } from './components/Layout.jsx'
import Settings from './pages/Settings.jsx'
import Strategy from './pages/Strategy.jsx'
import { registerSW, currentSubscription } from './lib/push.js'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

// L'app è la strategia Apertura USA: si apre direttamente sulla sua pagina ("/" e "/strategia", usato dalle notifiche).
export default function App() {
  const [pushOn, setPushOn] = useState(false)

  useEffect(() => {
    registerSW().then(() => currentSubscription()).then(sub => setPushOn(!!sub)).catch(() => {})
  }, [])

  return (
    <Ctx.Provider value={{ pushOn, setPushOn }}>
      <BrowserRouter>
        <Navbar pushOn={pushOn} />
        <main className="wrap" style={{ paddingTop: 14 }}>
          <Routes>
            <Route path="/impostazioni" element={<Settings />} />
            <Route path="*" element={<Strategy />} />
          </Routes>
        </main>
        <Footer />
      </BrowserRouter>
    </Ctx.Provider>
  )
}
