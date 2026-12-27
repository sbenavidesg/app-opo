import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { EstadoTema } from '../dominio/tipos'

type Variante = 'principal' | 'secundario' | 'texto'
const estilos: Record<Variante, string> = {
  principal: 'bg-petroleo text-sobre hover:opacity-90 font-semibold px-6 py-3',
  secundario: 'border border-linea bg-panel hover:bg-tenue font-medium px-5 py-2.5',
  texto: 'text-petroleo underline underline-offset-4 hover:no-underline px-1 py-1',
}
export const claseBoton = (v: Variante = 'secundario') => `inline-flex items-center justify-center gap-2 rounded-lg disabled:opacity-45 ${estilos[v]}`

export const Boton = ({ variante = 'secundario', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) => (
  <button type="button" {...p} className={`${claseBoton(variante)} ${className}`} />
)

export const Titulo = ({ children, nota }: { children: ReactNode; nota?: ReactNode }) => (
  <header className="mb-8">
    <h1 className="text-3xl font-bold">{children}</h1>
    {nota && <p className="mt-2 max-w-[68ch] text-suave">{nota}</p>}
  </header>
)

export const Aviso = ({ children }: { children: ReactNode }) => <p className="rounded-lg bg-aviso-fondo px-4 py-3 text-aviso">{children}</p>

export const Barra = ({ valor, etiqueta }: { valor: number; etiqueta: string }) => (
  <div role="img" aria-label={etiqueta} className="h-2.5 overflow-hidden rounded-full bg-tenue">
    <div className="h-full rounded-full bg-petroleo" style={{ width: `${Math.min(100, Math.max(0, valor))}%` }} />
  </div>
)

export const ESTADOS: { id: EstadoTema; nombre: string }[] = [
  { id: 'sin-empezar', nombre: 'Sin empezar' },
  { id: 'en-curso', nombre: 'En curso' },
  { id: 'repasado', nombre: 'Repasado' },
  { id: 'dominado', nombre: 'Dominado' },
]
const relleno: Record<EstadoTema, string> = { 'sin-empezar': '0%', 'en-curso': '34%', repasado: '67%', dominado: '100%' }
export const MarcaEstado = ({ estado }: { estado: EstadoTema }) => (
  <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-suave">
    <span aria-hidden className="relative h-4 w-4 overflow-hidden rounded-full border-2 border-petroleo">
      <span className="absolute inset-x-0 bottom-0 bg-petroleo" style={{ height: relleno[estado] }} />
    </span>
    {ESTADOS.find((e) => e.id === estado)!.nombre}
  </span>
)

export function duracion(ms: number): string {
  const min = Math.round(ms / 60_000)
  if (min < 1) return 'menos de 1 min'
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}
export const fechaLarga = (d: Date | number) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(d)
/** «2027-05-22» como fecha local, sin saltos por la zona horaria. */
export const deISO = (s: string) => new Date(`${s}T12:00:00`)
