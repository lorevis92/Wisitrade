import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
// caratteri inclusi nell'app, nessun servizio esterno: Anton dove Impact non c'è (Android), Inter per tutto il resto
import '@fontsource/anton/latin-400.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import './styles.css'

createRoot(document.getElementById('root')).render(<App />)
