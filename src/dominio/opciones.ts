import type { Sesion } from './tipos'
import { barajar } from './seleccion'

/** Generador con semilla: el mismo test muestra siempre el mismo orden, también al recargar. */
function azarCon(semilla: string) {
  let h = 2166136261
  for (const c of semilla) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Posición original de cada opción en pantalla. Los exámenes oficiales conservan su orden. */
export const ordenOpciones = (s: Pick<Sesion, 'id' | 'tipo'>, pregunta: string): number[] =>
  s.tipo === 'examen' ? [0, 1, 2, 3] : barajar([0, 1, 2, 3], azarCon(s.id + pregunta))
