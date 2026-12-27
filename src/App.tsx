import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router'
import { Aviso, Boton } from './componentes/base'
import { abrirCuenta, type Cuenta, cuenta, ErrorApi, pedir } from './datos/cuenta'
import { db } from './datos/db'
import { useDatos, useHoy, usePlan } from './datos/plan'
import { escuchar, leerEstado, mantenerSincronizado, sincronizarYa } from './datos/sincronizar'
import { Administracion } from './pantallas/Administracion'
import { Ajustes } from './pantallas/Ajustes'
import { Avance } from './pantallas/Avance'
import { Calendario } from './pantallas/Calendario'
import { Entrar, mensajeDe } from './pantallas/Entrar'
import { Hoy } from './pantallas/Hoy'
import { Practicar } from './pantallas/Practicar'
import { Sesion } from './pantallas/Sesion'
import { TemaDetalle } from './pantallas/TemaDetalle'
import { Temario } from './pantallas/Temario'

const MENU = [
  ['/', 'Hoy'], ['/calendario', 'Calendario'], ['/temario', 'Temario'], ['/practicar', 'Practicar'], ['/avance', 'Mi avance'], ['/ajustes', 'Ajustes'],
  ...(cuenta?.rol === 'admin' ? [['/admin', 'Administración'] as const] : []),
] as const

const useEstado = () => useSyncExternalStore(escuchar, leerEstado)

function Guardado() {
  const e = useEstado()
  if (e.tipo === 'local') return null
  const texto = e.tipo === 'guardado' ? `Guardado a las ${new Date(e.hora).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`
    : e.tipo === 'guardando' ? 'Guardando…' : e.tipo === 'fallo' ? 'Guardado aquí, pero el servidor ha fallado. Se volverá a intentar.' : 'Guardado aquí. Se subirá al volver la conexión.'
  return <p role="status" className="px-3 text-sm text-suave">{texto}</p>
}

/** Apunta lo que propone el plan de hoy, para poder decir mañana qué se movió. */
function ApuntarDia() {
  const datos = useDatos()
  const hoy = useHoy()
  const plan = usePlan(datos, hoy)
  // Antes hay que saber si otro dispositivo ya lo apuntó.
  const listo = useEstado().tipo !== 'guardando'
  const propuestas = plan?.dias[0]?.tareas
  const falta = listo && !!propuestas?.length && !datos?.dias.some((d) => d.fecha === hoy)
  useEffect(() => { if (falta) void db.dias.add({ fecha: hoy, propuestas: propuestas! }).catch(() => {}) }, [falta])
  return null
}

function Marco() {
  const { pathname } = useLocation()
  useEffect(() => { scrollTo(0, 0) }, [pathname])
  useEffect(mantenerSincronizado, [])
  // En un dispositivo nuevo, hasta no bajar lo que ya había no se puede escribir encima.
  const bajado = useLiveQuery(async () => !cuenta || !!(await db.meta.get('version')))
  const { tipo } = useEstado()
  if (!bajado) return (
    <main className="mx-auto grid max-w-md gap-5 px-6 py-24">
      {tipo === 'pendiente' || tipo === 'fallo' ? <><Aviso>No se ha podido bajar tu progreso. Comprueba la conexión.</Aviso><Boton onClick={() => void sincronizarYa()}>Reintentar</Boton></> : <p role="status">Cargando tu progreso…</p>}
    </main>
  )
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[13rem_1fr]">
      <ApuntarDia />
      <aside className="border-linea bg-panel px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2 max-lg:border-b lg:sticky lg:top-0 lg:h-screen lg:border-r lg:py-8">
        <div className="flex items-baseline justify-between gap-4 lg:block">
          <p className="px-3 text-lg leading-tight font-bold text-petroleo">Preparación GACE</p>
          <div className="lg:absolute lg:bottom-6 lg:left-4 lg:right-4"><Guardado /></div>
        </div>
        <nav aria-label="Principal" className="mt-2 flex flex-wrap gap-1 lg:mt-8 lg:grid">
          {MENU.map(([a, n]) => (
            <NavLink key={a} to={a} end={a === '/'} className={({ isActive }) => `rounded-lg px-3 py-2.5 ${isActive ? 'bg-tenue font-semibold text-petroleo' : 'hover:bg-tenue'}`}>{n}</NavLink>
          ))}
        </nav>
      </aside>
      <main className="mx-auto w-full max-w-6xl min-w-0 px-7 pt-8 pb-[max(2.5rem,env(safe-area-inset-bottom))] xl:px-10 xl:pt-10">
        <Routes>
          <Route path="/" element={<Hoy />} />
          <Route path="/calendario" element={<Calendario />} />
          <Route path="/temario" element={<Temario />} />
          <Route path="/temario/:id" element={<TemaDetalle />} />
          <Route path="/practicar" element={<Practicar />} />
          <Route path="/sesion/:id" element={<Sesion />} />
          <Route path="/avance" element={<Avance />} />
          <Route path="/ajustes" element={<Ajustes />} />
          {cuenta?.rol === 'admin' && <Route path="/admin" element={<Administracion />} />}
          <Route path="*" element={<Hoy />} />
        </Routes>
      </main>
    </div>
  )
}

/** Con una cuenta ya abierta no espera al servidor, para poder estudiar sin conexión. */
function Puerta() {
  const [paso, setPaso] = useState<'mirando' | 'entrar' | 'dentro' | { fallo: string }>(cuenta ? 'dentro' : 'mirando')
  const sinAcceso = useEstado().tipo === 'sin-acceso'
  useEffect(() => {
    if (paso !== 'mirando') return
    pedir<Cuenta>('yo').then(abrirCuenta, (e) => {
      // Donde no hay servidor, la app funciona sola en el navegador. Se recuerda para poder abrirla también sin conexión.
      if (e instanceof ErrorApi && e.codigo === 'sin-servidor') { localStorage.setItem('sin-servidor', '1'); setPaso('dentro') }
      else if (e instanceof TypeError && localStorage.getItem('sin-servidor')) setPaso('dentro')
      else if (e instanceof ErrorApi && e.estado === 401) setPaso('entrar')
      else setPaso({ fallo: mensajeDe(e) })
    })
  }, [paso])
  if (paso === 'mirando') return null
  if (typeof paso === 'object') return <main className="mx-auto grid max-w-md gap-5 px-6 py-24"><h1 className="text-3xl font-bold text-petroleo">Preparación GACE</h1><Aviso>{paso.fallo}</Aviso><Boton onClick={() => setPaso('mirando')}>Reintentar</Boton></main>
  if (paso === 'entrar' || sinAcceso) return <Entrar {...(sinAcceso && { aviso: 'Vuelve a entrar para seguir. Lo que tenías aquí no se ha perdido.' })} alEntrar={() => { setPaso('dentro'); void sincronizarYa() }} />
  return <HashRouter><Marco /></HashRouter>
}
export const App = Puerta
