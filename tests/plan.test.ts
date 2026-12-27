import { expect, it } from 'vitest'
import { temas } from '../src/datos/contenido'
import { AJUSTES_INICIALES } from '../src/datos/db'
import { diaSemana, MINUTOS_TEMA, minutosDe, planificar, sumarDias } from '../src/dominio/plan'
import type { Ajustes, Hecha, Intento, ProgresoTema, Tarea } from '../src/dominio/tipos'

const HOY = '2026-12-28' // lunes
const plan = (x: { hoy?: string; ajustes?: Partial<Ajustes>; progreso?: ProgresoTema[]; hechas?: Hecha[]; intentos?: Intento[] } = {}) =>
  planificar({ temas, progreso: x.progreso ?? [], intentos: x.intentos ?? [], hechas: x.hechas ?? [], ajustes: { ...AJUSTES_INICIALES, ...x.ajustes }, hoy: x.hoy ?? HOY })
const hecha = (fecha: string, tarea: Tarea): Hecha => ({ id: `${fecha}|${tarea.id}`, fecha, tarea })
const estudio = (p: ReturnType<typeof plan>) => p.dias.flatMap((d) => d.tareas).filter((t) => t.tipo === 'estudio')

it('coloca los 58 temas antes del repaso final, empezando por el bloque IV', () => {
  const p = plan()
  expect(p.cabe).toBe(1)
  expect(p.fuera).toBe(0)
  expect(new Set(estudio(p).map((t) => t.tema)).size).toBe(58)
  expect(p.dias[0]!.tareas[0]!.tema).toBe('IV-01')
  expect(estudio(p).filter((t) => t.ultima)).toHaveLength(58)
  expect(estudio(p).filter((t) => t.tema === 'IV-01').reduce((n, t) => n + t.minutos, 0)).toBe(MINUTOS_TEMA.IV)
  expect(p.dias.filter((d) => d.repaso).flatMap((d) => d.tareas).some((t) => t.tipo === 'estudio')).toBe(false)
})

it('respeta los minutos de cada día, los días bloqueados y la víspera', () => {
  const ajustes = { bloqueados: ['2026-12-31', '2027-01-01'], minutos: [30, 0, 45, 0, 0, 180, 0] }
  const p = plan({ ajustes })
  for (const d of p.dias) {
    const m = d.tareas.reduce((n, t) => n + t.minutos, 0)
    expect(m).toBeLessThanOrEqual(minutosDe(d.fecha, { ...AJUSTES_INICIALES, ...ajustes }) + 15)
    if (ajustes.bloqueados.includes(d.fecha) || diaSemana(d.fecha) === 1) expect(m).toBe(0)
  }
  expect(p.dias.at(-1)).toMatchObject({ fecha: '2027-05-21', tareas: [] })
})

it('lo que no se hizo pasa al día siguiente sin perderse', () => {
  const ayer = plan().dias[0]!.tareas
  expect(plan({ hoy: sumarDias(HOY, 1) }).dias[0]!.tareas).toEqual(ayer)
})

it('lo hecho avanza el plan y al terminar la última parte se pasa al tema siguiente', () => {
  const t1 = plan().dias[0]!.tareas[0]!
  const p = plan({ hechas: [hecha(HOY, t1)] })
  expect(p.dias[0]!.tareas).toEqual([])
  expect(p.dias[1]!.tareas[0]).toMatchObject({ id: 'estudio:IV-01:1', tema: 'IV-01' })
  const q = plan({ progreso: [{ tema: 'IV-01', estado: 'repasado', actualizado: 0 }] })
  expect(q.dias[0]!.tareas[0]!.tema).toBe('IV-02')
})

it('con poco tiempo recorta cada tema y avisa de los que no caben', () => {
  const justo = plan({ ajustes: { minutos: [45, 45, 45, 45, 45, 120, 0] } })
  expect(justo.cabe).toBeLessThan(1)
  expect(justo.fuera).toBe(0)
  const imposible = plan({ ajustes: { minutos: [15, 0, 0, 0, 0, 0, 0] } })
  expect(imposible.fuera).toBeGreaterThan(0)
  expect(plan({ ajustes: { minutos: [0, 0, 0, 0, 0, 0, 0] } }).dias.every((d) => !d.tareas.length)).toBe(true)
})

it('pone un simulacro por semana en las cuatro últimas y no lo repite si ya está hecho', () => {
  const p = plan({ hoy: '2027-04-26' })
  const dias = p.dias.filter((d) => d.tareas.some((t) => t.tipo === 'simulacro')).map((d) => d.fecha)
  expect(dias).toEqual(['2027-05-01', '2027-05-08', '2027-05-15'])
  const s: Tarea = { id: 'simulacro', tipo: 'simulacro', minutos: 100 }
  expect(plan({ hoy: '2027-04-27', hechas: [hecha('2027-04-26', s)] }).dias.find((d) => d.fecha === '2027-05-01')!.tareas.some((t) => t.tipo === 'simulacro')).toBe(false)
})

it('un tema flojo recibe refuerzo cuanto antes, una vez por semana', () => {
  const intentos = [1, 2, 3].map((n): Intento => ({ id: `s:${n}`, sesion: 's', pregunta: `${n}`, tema: 'V-02', acierto: false, fecha: n }))
  const t = plan({ intentos }).dias[0]!.tareas[0]!
  expect(t).toMatchObject({ tipo: 'refuerzo', tema: 'V-02' })
  const p = plan({ intentos, hechas: [hecha(HOY, t)], hoy: sumarDias(HOY, 1) })
  expect(p.dias.flatMap((d) => d.tareas).some((x) => x.tipo === 'refuerzo')).toBe(false)
})

it('con el examen pasado no hay nada que planificar', () => {
  expect(plan({ hoy: '2027-06-01' }).dias).toEqual([])
})

it('desmarcar una parte intermedia no deja una tarea repetida que no se puede cerrar', () => {
  const t = (n: number): Tarea => ({ id: `estudio:IV-01:${n}`, tipo: 'estudio', tema: 'IV-01', minutos: 60 })
  expect(plan({ hoy: sumarDias(HOY, 1), hechas: [hecha(HOY, t(1))] }).dias[0]!.tareas[0]!.id).toBe('estudio:IV-01:2')
})

it('el test semanal sigue ahí aunque se deje para el final o el sábado esté libre', () => {
  const sabado = '2027-01-02'
  const antes = hecha('2026-12-30', { id: 'estudio:IV-01:0', tipo: 'estudio', tema: 'IV-01', minutos: 60 })
  const estudios = plan({ hoy: sabado, hechas: [antes] }).dias[0]!.tareas.filter((t) => t.tipo === 'estudio').map((t) => hecha(sabado, t))
  expect(plan({ hoy: sabado, hechas: [antes, ...estudios] }).dias[0]!.tareas.map((t) => t.tipo)).toEqual(['test'])
  expect(plan({ ajustes: { bloqueados: [sabado] } }).dias.find((d) => d.fecha === '2027-01-03')!.tareas[0]!.tipo).toBe('test')
})

it('el primer día no empieza con un test', () => {
  expect(plan({ hoy: '2027-01-03' }).dias[0]!.tareas[0]!.tipo).toBe('estudio')
})
