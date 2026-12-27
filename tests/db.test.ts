import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { examenes, preguntaPorId } from '../src/datos/contenido'
import { crearSesion, db, guardarProgreso, terminarSesion } from '../src/datos/db'
import { indiceCorrecto, puntuablesDeExamen, puntuar } from '../src/dominio/puntuacion'

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())) })

it('acertar todo el examen de mayo da 100, con la reserva en lugar de la 82', async () => {
  const ids = puntuablesDeExamen(examenes[0]!)
  expect(ids).toHaveLength(100)
  expect(ids).not.toContain('of-2026-05-082')
  expect(ids.at(-1)).toBe('of-2026-05-R1')
  const ps = ids.map((id) => preguntaPorId.get(id)!)
  expect(puntuar(ps, Object.fromEntries(ps.map((p) => [p.id, indiceCorrecto(p)]))).directa).toBe(100)
})

it('terminar dos veces no duplica los resultados y un test a medias solo apunta lo contestado', async () => {
  const preguntas = examenes[0]!.orden.slice(0, 5)
  const id = await crearSesion({ tipo: 'test', titulo: 't', preguntas, limiteMin: null, examen: null })
  const s = { ...(await db.sesiones.get(id))!, respuestas: { [preguntas[0]!]: 0, [preguntas[1]!]: 0 } }
  await terminarSesion(s)
  await terminarSesion(s)
  expect(await db.intentos.count()).toBe(2)
})

it('en un examen lo no contestado consta en blanco', async () => {
  const id = await crearSesion({ tipo: 'examen', titulo: 'e', preguntas: examenes[1]!.orden, limiteMin: 100, examen: '2026-07' })
  await terminarSesion((await db.sesiones.get(id))!)
  expect(await db.intentos.filter((i) => i.acierto === null).count()).toBe(100)
})

it('cambiar el estado conserva las notas', async () => {
  await guardarProgreso('I-01', { notas: 'hola' })
  await guardarProgreso('I-01', { estado: 'repasado' })
  expect(await db.progreso.get('I-01')).toMatchObject({ notas: 'hola', estado: 'repasado' })
})
