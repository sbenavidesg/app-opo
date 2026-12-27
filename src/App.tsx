import { useEffect } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router'
import { Ajustes } from './pantallas/Ajustes'
import { Avance } from './pantallas/Avance'
import { Hoy } from './pantallas/Hoy'
import { Practicar } from './pantallas/Practicar'
import { Sesion } from './pantallas/Sesion'
import { TemaDetalle } from './pantallas/TemaDetalle'
import { Temario } from './pantallas/Temario'

const MENU = [['/', 'Hoy'], ['/temario', 'Temario'], ['/practicar', 'Practicar'], ['/avance', 'Mi avance'], ['/ajustes', 'Ajustes']] as const

function Marco() {
  const { pathname } = useLocation()
  useEffect(() => { scrollTo(0, 0) }, [pathname])
  return (
    <div className="grid min-h-screen grid-cols-[14rem_1fr]">
      <aside className="sticky top-0 h-screen border-r border-linea bg-panel px-4 py-8">
        <p className="px-3 text-lg leading-tight font-bold text-petroleo">Preparación GACE</p>
        <nav aria-label="Principal" className="mt-8 grid gap-1">
          {MENU.map(([a, n]) => (
            <NavLink key={a} to={a} end={a === '/'} className={({ isActive }) => `rounded-lg px-3 py-2.5 ${isActive ? 'bg-tenue font-semibold text-petroleo' : 'hover:bg-tenue'}`}>{n}</NavLink>
          ))}
        </nav>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-10 py-10">
        <Routes>
          <Route path="/" element={<Hoy />} />
          <Route path="/temario" element={<Temario />} />
          <Route path="/temario/:id" element={<TemaDetalle />} />
          <Route path="/practicar" element={<Practicar />} />
          <Route path="/sesion/:id" element={<Sesion />} />
          <Route path="/avance" element={<Avance />} />
          <Route path="/ajustes" element={<Ajustes />} />
          <Route path="*" element={<Hoy />} />
        </Routes>
      </main>
    </div>
  )
}
export const App = () => <HashRouter><Marco /></HashRouter>
