import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { aFecha, planificar } from '../dominio/plan'
import type { Ajustes, Dia, Hecha, Intento, ProgresoTema, Reporte, Sesion, Tarea } from '../dominio/tipos'
import { temas } from './contenido'
import { db, guardarEstado, leerAjustes } from './db'

/** Todo lo que hace falta para enseñar el avance y el calendario, sea de esta cuenta o de otra. */
export interface DatosAlumna { progreso: ProgresoTema[]; intentos: Intento[]; sesiones: Sesion[]; dias: Dia[]; hechas: Hecha[]; reportes: Reporte[]; ajustes: Ajustes }

export const useDatos = () => useLiveQuery(async (): Promise<DatosAlumna> => ({
  progreso: await db.progreso.toArray(),
  intentos: await db.resultados.toArray(),
  sesiones: await db.sesiones.orderBy('inicio').reverse().toArray(),
  dias: await db.dias.toArray(),
  hechas: await db.hechas.toArray(),
  reportes: await db.reportes.toArray(),
  ajustes: await leerAjustes(),
}))

/** La fecha de hoy, que cambia sola si la app sigue abierta al día siguiente. */
export function useHoy() {
  const [hoy, setHoy] = useState(() => aFecha(new Date()))
  useEffect(() => {
    const mirar = () => setHoy(aFecha(new Date()))
    const t = setInterval(mirar, 60_000)
    document.addEventListener('visibilitychange', mirar)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', mirar) }
  }, [])
  return hoy
}

export const usePlan = (d: DatosAlumna | undefined, hoy: string) => useMemo(() => d && planificar({ temas, ...d, hoy }), [d, hoy])

export async function completar(fecha: string, tarea: Tarea) {
  await db.transaction('rw', db.hechas, db.progreso, async () => {
    await db.hechas.put({ id: `${fecha}|${tarea.id}`, fecha, tarea })
    if (tarea.tipo !== 'estudio') return
    const estado = (await db.progreso.get(tarea.tema!))?.estado ?? 'sin-empezar'
    if (estado === 'sin-empezar' || estado === 'en-curso') await guardarEstado(tarea.tema!, tarea.ultima ? 'repasado' : 'en-curso')
  })
}
export async function deshacer({ id, tarea }: Hecha) {
  await db.transaction('rw', db.hechas, db.progreso, async () => {
    await db.hechas.delete(id)
    if (tarea.tipo === 'estudio' && (await db.progreso.get(tarea.tema!))?.estado === 'repasado') await guardarEstado(tarea.tema!, 'en-curso')
  })
}
