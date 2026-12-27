import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import './estilo.css'

registerSW()
// Pide al navegador que no borre el progreso si anda justo de espacio.
void navigator.storage?.persist?.()
createRoot(document.getElementById('root')!).render(<App />)
