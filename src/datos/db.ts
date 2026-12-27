import Dexie, { type EntityTable, type Table } from 'dexie'
import { acierta } from '../dominio/puntuacion'
import type { Ajustes, BloqueId, Consulta, Dia, EstadoTema, Hecha, Intento, Nota, ProgresoTema, Reporte, Sesion } from '../dominio/tipos'
import { cambiosAlReiniciar, type Registro } from '../dominio/reinicio'
import { preguntaPorId } from './contenido'
import { cuenta } from './cuenta'

export const db = new Dexie(cuenta ? `gace-${cuenta.usuario}` : 'gace') as Dexie & {
  progreso: EntityTable<ProgresoTema, 'tema'>
  sesiones: EntityTable<Sesion, 'id'>
  resultados: EntityTable<Intento, 'id'>
  reportes: EntityTable<Reporte, 'pregunta'>
  ajustes: EntityTable<Ajustes, 'id'>
  notas: EntityTable<Nota, 'tema'>
  dias: EntityTable<Dia, 'fecha'>
  hechas: EntityTable<Hecha, 'id'>
  consultas: EntityTable<Consulta, 'id'>
  /** Última copia que comparten este dispositivo y el servidor. */
  base: Table<{ tabla: string; clave: string; datos: string }, [string, string]>
  meta: EntityTable<{ id: string; valor: number }, 'id'>
}
db.version(1).stores({
  progreso: 'tema',
  sesiones: 'id, inicio',
  intentos: '++id, pregunta, tema, sesion',
  reportes: 'pregunta',
  ajustes: 'id',
})

db.version(2).stores({
  resultados: 'id, pregunta, tema, sesion',
  notas: 'tema',
  dias: 'fecha',
  hechas: 'id, fecha',
  consultas: 'id, origen, fecha',
  base: '[tabla+clave]',
  meta: 'id',
}).upgrade(async (t) => {
  const viejos = (await t.table('intentos').toArray()) as Intento[]
  await t.table('resultados').bulkPut(viejos.map((i) => ({ ...i, id: `${i.sesion}:${i.pregunta}` })))
  const progreso = (await t.table('progreso').toArray()) as (ProgresoTema & { notas?: string })[]
  await t.table('notas').bulkPut(progreso.flatMap(({ tema, notas }) => (notas ? [{ tema, texto: notas }] : [])))
  await t.table('progreso').bulkPut(progreso.map(({ notas: _, ...p }) => p))
})
db.version(3).stores({ intentos: null })

/** Tablas que se copian al servidor y a la copia de seguridad, con el campo que las identifica. */
export const TABLAS = { progreso: 'tema', sesiones: 'id', resultados: 'id', reportes: 'pregunta', ajustes: 'id', notas: 'tema', dias: 'fecha', hechas: 'id', consultas: 'id' } as const
export type Tabla = keyof typeof TABLAS

export const AJUSTES_INICIALES: Ajustes = { id: 'unico', fechaExamen: '2027-05-22', fechaOficial: false, minutos: [60, 60, 60, 60, 60, 180, 120], bloqueados: [] }
export const leerAjustes = async (): Promise<Ajustes> => ({ ...AJUSTES_INICIALES, ...(await db.ajustes.get('unico')) })
export const guardarAjustes = (cambios: Partial<Ajustes>) =>
  db.transaction('rw', db.ajustes, async () => { await db.ajustes.put({ ...(await leerAjustes()), ...cambios }) })

export async function todosLosRegistros(): Promise<Registro[]> {
  const nombres = Object.keys(TABLAS) as Tabla[]
  return (await Promise.all(nombres.map(async (tabla) =>
    (await db.table(tabla).toArray()).map((datos: Record<string, unknown>) => ({ tabla, clave: String(datos[TABLAS[tabla]]), datos }))))).flat()
}
export async function aplicar(registros: Registro[]) {
  for (const r of registros) {
    if (r.datos === null) await db.table(r.tabla).delete(r.clave)
    else await db.table(r.tabla).put(r.datos)
  }
}
export const reiniciarBloque = (bloque: BloqueId, conNotas: boolean) =>
  db.transaction('rw', Object.keys(TABLAS), async () => { await aplicar(cambiosAlReiniciar(bloque, await todosLosRegistros(), conNotas)) })

export const guardarEstado = (tema: string, estado: EstadoTema) => db.progreso.put({ tema, estado, actualizado: Date.now() })

export async function crearSesion(datos: Pick<Sesion, 'tipo' | 'titulo' | 'preguntas' | 'limiteMin' | 'examen'>): Promise<string> {
  const id = crypto.randomUUID()
  const bloques = [...new Set(datos.preguntas.flatMap((p) => (preguntaPorId.get(p)?.tema.split('-')[0] as BloqueId | undefined) ?? []))]
  await db.sesiones.add({ ...datos, id, bloques, respuestas: {}, marcadas: [], indice: 0, inicio: Date.now(), transcurrido: 0, fin: null })
  return id
}

/** Cierra la sesión y apunta los resultados una sola vez, aunque se llame dos veces. */
export async function terminarSesion(sesion: Sesion, ahora = Date.now()) {
  await db.transaction('rw', db.sesiones, db.resultados, async () => {
    const guardada = await db.sesiones.get(sesion.id)
    if (!guardada || guardada.fin !== null) return
    await db.sesiones.put({ ...sesion, fin: ahora })
    const intentos = sesion.preguntas.flatMap((id): Intento[] => {
      const p = preguntaPorId.get(id)
      if (!p || p.respuesta === null) return []
      const acierto = acierta(p, sesion.respuestas)
      // En un test cortado a medias, lo que no se llegó a contestar no cuenta como visto.
      if (acierto === null && sesion.tipo === 'test') return []
      return [{ id: `${sesion.id}:${id}`, sesion: sesion.id, pregunta: id, tema: p.tema, acierto, fecha: ahora }]
    })
    await db.resultados.bulkPut(intentos)
  })
}
