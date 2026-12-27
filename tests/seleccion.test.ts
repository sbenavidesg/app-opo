import { describe, expect, it } from 'vitest'
import { diasHasta, siguienteTema, temasFlojos } from '../src/dominio/avance'
import { ordenOpciones } from '../src/dominio/opciones'
import { disponibles, elegirSimulacro, falladas, repartir } from '../src/dominio/seleccion'
import type { Intento, Tema } from '../src/dominio/tipos'
import { cargar, validar } from '../scripts/validar-contenido.mjs'

const c = cargar()
const intento = (pregunta: string, acierto: boolean | null, fecha: number, tema = 'I-01'): Intento => ({ sesion: 's', pregunta, tema, acierto, fecha })

describe('selección', () => {
  it('falladas: manda el último intento contestado', () => {
    const f = falladas([intento('a', false, 1), intento('a', true, 2), intento('b', true, 1), intento('b', false, 2), intento('c', false, 1), intento('c', null, 2)])
    expect([...f].sort()).toEqual(['b', 'c'])
  })
  it('reparte sin perder ninguna', () => {
    const r = repartir({ a: 1, b: 1, c: 1 }, 100)
    expect(r.a + r.b + r.c).toBe(100)
  })
  it('ni anuladas ni reportadas entran en los test', () => {
    const ids = disponibles(c.preguntas, new Set(['of-2026-05-001'])).map((p) => p.id)
    expect(ids).toHaveLength(208)
    expect(ids).not.toContain('of-2026-05-082')
  })
  it('el simulacro tiene 100 distintas, de los seis bloques, y prefiere las no vistas', () => {
    const libres = disponibles(c.preguntas, new Set())
    const vistas = new Set(libres.filter((_, i) => i % 3 === 0).map((p) => p.id))
    const s = elegirSimulacro(libres, c.examenes, vistas)
    expect(new Set(s.map((p) => p.id)).size).toBe(100)
    expect(new Set(s.map((p) => p.tema.split('-')[0])).size).toBe(6)
    expect(s.filter((p) => vistas.has(p.id)).length).toBeLessThan(5)
  })
  it('las opciones se barajan siempre igual en un test y no se tocan en un examen', () => {
    const t = { id: 'abc', tipo: 'test' as const }
    expect(ordenOpciones(t, 'p')).toEqual(ordenOpciones(t, 'p'))
    expect([...ordenOpciones(t, 'p')].sort()).toEqual([0, 1, 2, 3])
    expect(ordenOpciones({ id: 'abc', tipo: 'examen' }, 'p')).toEqual([0, 1, 2, 3])
    const primeras = new Set(Array.from({ length: 40 }, (_, i) => ordenOpciones(t, `p${i}`)[0]))
    expect(primeras.size).toBe(4)
  })
})

describe('avance', () => {
  const temas = c.temario.temas as Tema[]
  it('un tema no es flojo hasta tener tres respuestas', () => {
    expect(temasFlojos(temas, [intento('a', false, 1), intento('b', false, 1)])).toEqual([])
    expect(temasFlojos(temas, [intento('a', false, 1), intento('b', false, 1), intento('c', true, 1)])[0]!.tema.id).toBe('I-01')
  })
  it('empieza por el bloque IV y después por lo que está en curso', () => {
    expect(siguienteTema(temas, [], []).tema.id).toBe('IV-01')
    expect(siguienteTema(temas, [{ tema: 'II-02', estado: 'en-curso', notas: '', actualizado: 1 }], []).tema.id).toBe('II-02')
  })
  it('cuenta días naturales, también con cambio de hora', () => {
    expect(diasHasta('2027-05-22', new Date(2026, 11, 27, 23, 59))).toBe(146)
    expect(diasHasta('2027-05-22', new Date(2027, 4, 22, 0, 1))).toBe(0)
  })
})

describe('contenido', () => {
  it('no tiene errores', () => expect(validar(c)).toEqual([]))
  it('el validador detecta duplicados, normas y preguntas que faltan', () => {
    const roto = structuredClone(c)
    roto.preguntas.push(structuredClone(roto.preguntas[0]))
    roto.preguntas[1].referencias[0].norma = 'NO-EXISTE'
    roto.preguntas[2].referencias[0].url = 'https://academia.example/tema'
    roto.examenes[0].orden[5] = 'of-inventada'
    const e = validar(roto).join('\n')
    for (const x of ['duplicado', 'repite', 'norma desconocida', 'enlace no oficial', 'falta la pregunta']) expect(e).toContain(x)
  })
})
