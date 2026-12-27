import { useState } from 'react'
import type { DatosAlumna } from '../datos/plan'
import { diasEntre, diaSemana, minutosDe, type Plan, sumarDias } from '../dominio/plan'
import { Aviso, Boton, deISO, fechaLarga } from './base'
import { corta, juntar, ListaTareas } from './Tareas'

const SEMANA = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']
const mesDe = (f: string) => f.slice(0, 7)
const nombreMes = (m: string) => new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(deISO(`${m}-01`))
const moverMes = (m: string, n: number) => { const [a, x] = m.split('-').map(Number) as [number, number]; return new Date(Date.UTC(a, x - 1 + n, 1)).toISOString().slice(0, 7) }

export function VistaCalendario({ datos, plan, hoy, editable, alBloquear }: { datos: DatosAlumna; plan: Plan; hoy: string; editable: boolean; alBloquear?: (fecha: string) => void }) {
  const [mes, setMes] = useState(mesDe(hoy))
  const [elegido, setElegido] = useState(hoy)
  const examen = datos.ajustes.fechaExamen
  const planDe = new Map(plan.dias.map((d) => [d.fecha, d]))
  const propuestasDe = new Map(datos.dias.map((d) => [d.fecha, d.propuestas]))
  const dia = (f: string) => {
    const hechas = datos.hechas.filter((h) => h.fecha === f)
    const ids = new Set(hechas.map((h) => h.tarea.id))
    const pendientes = f < hoy ? (propuestasDe.get(f) ?? []).filter((t) => !ids.has(t.id)) : (planDe.get(f)?.tareas ?? [])
    return { hechas, pendientes, filas: juntar(pendientes, hechas) }
  }
  const primero = sumarDias(`${mes}-01`, -diaSemana(`${mes}-01`))
  const ultimo = sumarDias(`${moverMes(mes, 1)}-01`, -1)
  const celdas = Array.from({ length: Math.ceil((diasEntre(primero, ultimo) + 1) / 7) * 7 }, (_, i) => sumarDias(primero, i))
  const { hechas, pendientes, filas } = dia(elegido)
  const bloqueado = datos.ajustes.bloqueados.includes(elegido)
  const sinHoras = !datos.ajustes.minutos.some(Boolean)

  return (
    <>
      <div className="mb-6 grid gap-3">
        {sinHoras && <Aviso>No hay horas de estudio puestas, así que no se puede repartir el temario.</Aviso>}
        {!sinHoras && plan.fuera > 0 && <Aviso>Con estas horas, {plan.fuera} {plan.fuera === 1 ? 'tema se queda' : 'temas se quedan'} fuera antes del examen. Añade tiempo algún día o quita días bloqueados.</Aviso>}
        {!sinHoras && !plan.fuera && plan.cabe < 0.95 && <Aviso>El tiempo va justo: cabe cerca del {Math.round(plan.cabe * 100)} % de lo recomendado por tema. El plan ya está recortado para que entren todos.</Aviso>}
      </div>
      <div className="grid items-start gap-8 xl:grid-cols-[1fr_22rem]">
        <section aria-label="Mes">
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 className="text-xl font-semibold first-letter:uppercase">{nombreMes(mes)}</h2>
            <div className="flex gap-2">
              <Boton onClick={() => setMes(moverMes(mes, -1))}>Anterior</Boton>
              <Boton onClick={() => { setMes(mesDe(hoy)); setElegido(hoy) }}>Hoy</Boton>
              <Boton onClick={() => setMes(moverMes(mes, 1))}>Siguiente</Boton>
            </div>
          </div>
          <div className="grid grid-cols-7 overflow-hidden rounded-xl border border-linea bg-linea gap-px">
            {SEMANA.map((d) => <p key={d} className="bg-panel py-2 text-center text-sm text-suave">{d}</p>)}
            {celdas.map((f) => {
              const x = dia(f)
              const nombres = [...new Set(x.filas.map((y) => corta(y.tarea)))]
              const completo = x.hechas.length > 0 && !x.pendientes.length
              const libre = datos.ajustes.bloqueados.includes(f)
              return (
                <button key={f} type="button" onClick={() => setElegido(f)} aria-pressed={f === elegido} aria-current={f === hoy ? 'date' : undefined}
                  aria-label={`${fechaLarga(deISO(f))}${f === examen ? ', examen' : ''}: ${nombres.join(', ') || 'sin tareas'}${completo ? ', hecho' : ''}`}
                  className={`flex min-h-24 flex-col items-start gap-1 px-2 py-1.5 text-left ${f === elegido ? 'bg-tenue' : 'bg-panel hover:bg-tenue'} ${mesDe(f) !== mes ? 'opacity-50' : ''}`}>
                  <span className={`grid size-7 place-items-center rounded-full text-sm tabular-nums ${f === hoy ? 'bg-petroleo font-bold text-sobre' : ''}`}>{Number(f.slice(8))}</span>
                  {f === examen ? <span className="text-sm font-bold">Examen</span>
                    : libre && !x.hechas.length ? <span className="text-sm text-suave">Libre</span>
                    : <span className={`text-sm leading-snug ${x.hechas.length || f >= hoy ? '' : 'text-suave'}`}>{nombres.slice(0, 3).join(', ')}{nombres.length > 3 && '…'}</span>}
                  {completo && <span className="text-sm font-semibold text-bien">Hecho</span>}
                </button>
              )
            })}
          </div>
        </section>
        <section className="rounded-xl border border-linea bg-panel p-6" aria-live="polite">
          <h2 className="text-xl font-semibold">{elegido === hoy ? 'Hoy' : fechaLarga(deISO(elegido))}</h2>
          {elegido === examen ? <p className="mt-2 text-suave">Día del examen{datos.ajustes.fechaOficial ? '' : ' (fecha estimada, no oficial)'}.</p>
            : <p className="mt-1 text-suave">{bloqueado ? 'Día libre.' : elegido >= hoy ? `${minutosDe(elegido, datos.ajustes)} min de estudio.` : ''}</p>}
          <div className="mt-2"><ListaTareas fecha={elegido} filas={filas} editable={editable && elegido === hoy} {...(elegido < hoy && { nota: 'Pasó a otro día' })} /></div>
          {!filas.length && elegido < hoy && <p className="mt-2 text-suave">No hay nada apuntado ese día.</p>}
          {elegido === hoy && hechas.length > 0 && !pendientes.length && <p className="mt-2">Lo de hoy está hecho.</p>}
          {editable && alBloquear && elegido >= hoy && elegido < examen && <Boton className="mt-5" onClick={() => alBloquear(elegido)}>{bloqueado ? 'Volver a estudiar este día' : 'Dejar libre este día'}</Boton>}
        </section>
      </div>
      <p className="mt-6 max-w-[72ch] text-sm text-suave">El plan se rehace cada día con lo que queda. Primero van los bloques IV, V y VI, que también entran en el caso práctico, y las cuatro últimas semanas son de repaso, con un simulacro por semana salvo la última. Los minutos por tema son orientativos, no oficiales.</p>
    </>
  )
}
