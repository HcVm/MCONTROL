import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {import.meta.env.VITE_DEMO === '1' && (
      <button className="btn btn-secondary" style={{position:'fixed', bottom:12, right:16, zIndex:100}}
        onClick={() => window.location.reload()}>Invitado · Reiniciar simulación</button>
    )}
  </StrictMode>,
)
