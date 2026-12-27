import { VistaCalendario } from '../componentes/VistaCalendario'
import { Titulo } from '../componentes/base'
import { guardarAjustes } from '../datos/db'
import { useDatos, useHoy, usePlan } from '../datos/plan'

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const OPCIONES = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360]
const horas = (m: number) => (m === 0 ? 'Nada' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`)

export function Calendario() {
  const datos = useDatos()
  const hoy = useHoy()
  const plan = usePlan(datos, hoy)
  if (!datos || !plan) return null
  const { minutos, bloqueados } = datos.ajustes
  return (
    <>
      <Titulo nota="Marca lo que termines. Lo que no dé tiempo a hacer se recoloca solo en los días siguientes.">Calendario</Titulo>
      <details className="mb-8 rounded-xl border border-linea bg-panel px-6 py-4">
        <summary className="font-semibold">Tiempo de estudio: {horas(minutos.reduce((a, b) => a + b, 0))} a la semana</summary>
        <div className="mt-4 grid grid-cols-4 gap-4 xl:grid-cols-7">
          {DIAS.map((d, i) => (
            <label key={d} className="grid gap-1 text-sm">{d}
              <select value={minutos[i]} onChange={(e) => void guardarAjustes({ minutos: minutos.map((m, j) => (j === i ? Number(e.target.value) : m)) })} className="rounded-lg border border-linea bg-panel px-3 py-2.5 text-base">
                {OPCIONES.map((m) => <option key={m} value={m}>{horas(m)}</option>)}
              </select>
            </label>
          ))}
        </div>
      </details>
      <VistaCalendario datos={datos} plan={plan} hoy={hoy} editable
        alBloquear={(f) => void guardarAjustes({ bloqueados: bloqueados.includes(f) ? bloqueados.filter((x) => x !== f) : [...bloqueados, f].sort() })} />
    </>
  )
}
