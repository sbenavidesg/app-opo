import Dexie, { type EntityTable } from 'dexie'
import { acierta } from '../dominio/puntuacion'
import type { Ajustes, EstadoTema, Intento, ProgresoTema, Reporte, Sesion } from '../dominio/tipos'
import { preguntaPorId } from './contenido'

export const db = new Dexie('gace') as Dexie & {
  progreso: EntityTable<ProgresoTema, 'tema'>
  sesiones: EntityTable<Sesion, 'id'>
  intentos: EntityTable<Intento, 'id'>
  reportes: EntityTable<Reporte, 'pregunta'>
  ajustes: EntityTable<Ajustes, 'id'>
}
db.version(1).stores({
  progreso: 'tema',
  sesiones: 'id, inicio',
  intentos: '++id, pregunta, tema, sesion',
  reportes: 'pregunta',
  ajustes: 'id',
})

export const AJUSTES_INICIALES: Ajustes = { id: 'unico', fechaExamen: '2027-05-22', fechaOficial: false }

export async function guardarProgreso(tema: string, cambios: { estado?: EstadoTema; notas?: string }) {
  await db.transaction('rw', db.progreso, async () => {
    const previo = (await db.progreso.get(tema)) ?? { tema, estado: 'sin-empezar' as const, notas: '', actualizado: 0 }
    await db.progreso.put({ ...previo, ...cambios, actualizado: Date.now() })
  })
}

export async function crearSesion(datos: Pick<Sesion, 'tipo' | 'titulo' | 'preguntas' | 'limiteMin' | 'examen'>): Promise<string> {
  const id = crypto.randomUUID()
  await db.sesiones.add({ ...datos, id, respuestas: {}, marcadas: [], indice: 0, inicio: Date.now(), transcurrido: 0, fin: null })
  return id
}

/** Cierra la sesión y apunta los resultados una sola vez, aunque se llame dos veces. */
export async function terminarSesion(sesion: Sesion, ahora = Date.now()) {
  await db.transaction('rw', db.sesiones, db.intentos, async () => {
    const guardada = await db.sesiones.get(sesion.id)
    if (!guardada || guardada.fin !== null) return
    await db.sesiones.put({ ...sesion, fin: ahora })
    const intentos = sesion.preguntas.flatMap((id): Intento[] => {
      const p = preguntaPorId.get(id)
      if (!p || p.respuesta === null) return []
      const acierto = acierta(p, sesion.respuestas)
      // En un test cortado a medias, lo que no se llegó a contestar no cuenta como visto.
      if (acierto === null && sesion.tipo === 'test') return []
      return [{ sesion: sesion.id, pregunta: id, tema: p.tema, acierto, fecha: ahora }]
    })
    await db.intentos.bulkAdd(intentos)
  })
}
