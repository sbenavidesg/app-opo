import type { Intento, ProgresoTema, Tema } from './tipos'

export interface Marcador { contestadas: number; aciertos: number }
const vacio = (): Marcador => ({ contestadas: 0, aciertos: 0 })
export const porcentaje = (m: Marcador) => (m.contestadas ? Math.round((m.aciertos / m.contestadas) * 100) : null)

export function porClave(intentos: Intento[], clave: (i: Intento) => string): Map<string, Marcador> {
  const r = new Map<string, Marcador>()
  for (const i of intentos) {
    if (i.acierto === null) continue
    const m = r.get(clave(i)) ?? vacio()
    m.contestadas++
    if (i.acierto) m.aciertos++
    r.set(clave(i), m)
  }
  return r
}
export const porTema = (is: Intento[]) => porClave(is, (i) => i.tema)
export const porBloque = (is: Intento[]) => porClave(is, (i) => i.tema.split('-')[0]!)

/** Con menos respuestas, el porcentaje de un tema no dice nada fiable. */
export const MINIMO_PARA_VALORAR = 3

/** Temas por debajo del 70 % de aciertos, del más flojo al menos flojo. */
export function temasFlojos(temas: Tema[], intentos: Intento[]) {
  const m = porTema(intentos)
  return temas
    .map((tema) => ({ tema, marcador: m.get(tema.id) ?? vacio() }))
    .filter(({ marcador }) => marcador.contestadas >= MINIMO_PARA_VALORAR && marcador.aciertos / marcador.contestadas < 0.7)
    .sort((a, b) => a.marcador.aciertos / a.marcador.contestadas - b.marcador.aciertos / b.marcador.contestadas)
}

/** Primero lo que está en curso, luego lo más flojo y después el siguiente sin empezar (antes los bloques IV, V y VI). */
export function siguienteTema(temas: Tema[], progreso: ProgresoTema[], intentos: Intento[]): { tema: Tema; motivo: string } {
  const estado = new Map(progreso.map((p) => [p.tema, p]))
  const enCurso = progreso.filter((p) => p.estado === 'en-curso').sort((a, b) => b.actualizado - a.actualizado)[0]
  const temaEnCurso = enCurso && temas.find((t) => t.id === enCurso.tema)
  if (temaEnCurso) return { tema: temaEnCurso, motivo: 'Lo tienes en curso' }
  const flojo = temasFlojos(temas, intentos)[0]
  if (flojo) return { tema: flojo.tema, motivo: 'Es el tema que más se te resiste' }
  const prioridad = ['IV', 'V', 'VI', 'I', 'II', 'III']
  const nuevos = temas.filter((t) => (estado.get(t.id)?.estado ?? 'sin-empezar') === 'sin-empezar')
  const nuevo = nuevos.sort((a, b) => prioridad.indexOf(a.bloque) - prioridad.indexOf(b.bloque) || a.numero - b.numero)[0]
  if (nuevo) return { tema: nuevo, motivo: 'Es el siguiente sin empezar' }
  const antiguo = [...progreso].sort((a, b) => a.actualizado - b.actualizado)[0]
  return { tema: temas.find((t) => t.id === antiguo?.tema) ?? temas[0]!, motivo: 'Es el que hace más tiempo que no tocas' }
}

/** Días naturales hasta la fecha, sin que influyan la hora ni el cambio de hora. */
export function diasHasta(fecha: string, hoy: Date): number {
  const [a, m, d] = fecha.split('-').map(Number) as [number, number, number]
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 86_400_000)
}
