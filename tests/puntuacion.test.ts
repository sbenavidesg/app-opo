import { describe, expect, it } from 'vitest'
import { formatearPuntos, puntuablesDeExamen, puntuar } from '../src/dominio/puntuacion'
import type { Pregunta } from '../src/dominio/tipos'

export const pregunta = (id: string, tema = 'I-01', respuesta: Pregunta['respuesta'] = 'a'): Pregunta => ({
  id, tema, respuesta, enunciado: id, opciones: ['1', '2', '3', '4'], explicacion: 'x', referencias: [], comprobada: null, origen: 'oficial', estado: respuesta ? 'vigente' : 'anulada',
})
const ps = Array.from({ length: 100 }, (_, i) => pregunta(`p${i}`))
const responder = (bien: number, mal: number) => Object.fromEntries(ps.slice(0, bien + mal).map((p, i) => [p.id, i < bien ? 0 : 1]))

describe('puntuación directa', () => {
  it('cada error resta un tercio y el blanco no resta', () => {
    expect(puntuar(ps, responder(60, 30))).toEqual({ aciertos: 60, errores: 30, blancos: 10, total: 100, directa: 50 })
    expect(puntuar(ps, {})).toMatchObject({ blancos: 100, directa: 0 })
  })
  it('tres errores anulan exactamente un acierto', () => expect(puntuar(ps, responder(1, 3)).directa).toBe(0))
  it('puede ser negativa', () => expect(puntuar(ps, responder(0, 2)).directa).toBeCloseTo(-2 / 3))
  it('las anuladas no cuentan aunque se contesten', () => {
    expect(puntuar([pregunta('x', 'I-01', null), pregunta('y')], { x: 1, y: 0 })).toMatchObject({ aciertos: 1, errores: 0, total: 1, directa: 1 })
  })
  it('se escribe con coma decimal', () => expect(formatearPuntos(151 / 3)).toBe('50,33'))
})

describe('anuladas y reservas', () => {
  const base = { id: 'e', titulo: 'E', orden: ['1', '2', '3'], reservas: ['R1', 'R2'] }
  it('sin anuladas, las reservas no entran', () => expect(puntuablesDeExamen({ ...base, anuladas: [] })).toEqual(['1', '2', '3']))
  it('la primera reserva sustituye a la anulada', () => expect(puntuablesDeExamen({ ...base, anuladas: ['2'] })).toEqual(['1', '3', 'R1']))
  it('una reserva anulada se salta', () => expect(puntuablesDeExamen({ ...base, anuladas: ['2', 'R1'] })).toEqual(['1', '3', 'R2']))
  it('si faltan reservas, el examen se queda más corto', () => expect(puntuablesDeExamen({ ...base, anuladas: ['1', '2', '3'] })).toEqual(['R1', 'R2']))
})
