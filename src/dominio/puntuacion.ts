import type { Examen, Pregunta, Respuestas } from './tipos'

export interface Resultado {
  aciertos: number
  errores: number
  blancos: number
  total: number
  /** Aciertos menos un tercio de los errores. Puede ser negativa. */
  directa: number
}

export const indiceCorrecto = (p: Pregunta) => (p.respuesta === null ? -1 : 'abcd'.indexOf(p.respuesta))

/** `null` = en blanco. Una pregunta anulada no se puede acertar ni fallar: hay que excluirla antes. */
export const acierta = (p: Pregunta, r: Respuestas): boolean | null => {
  const elegida = r[p.id]
  return elegida === undefined ? null : elegida === indiceCorrecto(p)
}

export function puntuar(preguntas: Pregunta[], r: Respuestas): Resultado {
  let aciertos = 0
  let errores = 0
  const puntuables = preguntas.filter((p) => p.respuesta !== null)
  for (const p of puntuables) {
    const a = acierta(p, r)
    if (a === true) aciertos++
    else if (a === false) errores++
  }
  // Se opera en tercios enteros para no arrastrar decimales.
  return { aciertos, errores, blancos: puntuables.length - aciertos - errores, total: puntuables.length, directa: (aciertos * 3 - errores) / 3 }
}

/** Preguntas que cuentan en un examen oficial: cada anulada se sustituye por la siguiente reserva, por su orden. */
export function puntuablesDeExamen(e: Examen): string[] {
  const anuladas = new Set(e.anuladas)
  const quedan = e.orden.filter((id) => !anuladas.has(id))
  const reservas = e.reservas.filter((id) => !anuladas.has(id))
  return [...quedan, ...reservas.slice(0, e.orden.length - quedan.length)]
}

const formato = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })
export const formatearPuntos = (n: number) => formato.format(n)
