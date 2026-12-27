import type { BloqueId, Examen, Intento, Pregunta } from './tipos'

export function barajar<T>(xs: readonly T[], azar: () => number = Math.random): T[] {
  const r = [...xs]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[r[i], r[j]] = [r[j]!, r[i]!]
  }
  return r
}

/** Solo entran en los test las preguntas vigentes que no se hayan reportado. */
export const disponibles = (ps: Pregunta[], reportadas: ReadonlySet<string>) =>
  ps.filter((p) => p.estado === 'vigente' && p.respuesta !== null && !reportadas.has(p.id))

/** Falladas: aquellas cuyo último intento contestado fue un error. Dejarla en blanco no cambia nada. */
export function falladas(intentos: Intento[]): Set<string> {
  const ultimo = new Map<string, Intento>()
  for (const i of intentos) {
    if (i.acierto === null) continue
    const previo = ultimo.get(i.pregunta)
    if (!previo || i.fecha >= previo.fecha) ultimo.set(i.pregunta, i)
  }
  return new Set([...ultimo.values()].filter((i) => !i.acierto).map((i) => i.pregunta))
}

/** Reparte `total` en proporción a los pesos, por restos mayores, para que sume exacto. */
export function repartir<K extends string>(pesos: Record<K, number>, total: number): Record<K, number> {
  const claves = Object.keys(pesos) as K[]
  const suma = claves.reduce((s, k) => s + pesos[k], 0)
  const cuotas = claves.map((k) => ({ k, exacta: suma ? (pesos[k] * total) / suma : 0 }))
  const r = Object.fromEntries(cuotas.map((c) => [c.k, Math.floor(c.exacta)])) as Record<K, number>
  let faltan = suma ? total - claves.reduce((s, k) => s + r[k], 0) : 0
  for (const c of cuotas.sort((a, b) => (b.exacta % 1) - (a.exacta % 1))) {
    if (faltan-- <= 0) break
    r[c.k]++
  }
  return r
}

/** Simulacro con el mismo peso por bloque que los exámenes oficiales y, dentro del bloque, primero lo no visto. */
export function elegirSimulacro(ps: Pregunta[], examenes: Examen[], vistas: ReadonlySet<string>, total = 100, azar: () => number = Math.random): Pregunta[] {
  const bloque = (p: Pregunta) => p.tema.split('-')[0] as BloqueId
  const oficiales = new Set(examenes.flatMap((e) => e.orden))
  const pesos: Record<BloqueId, number> = { I: 0, II: 0, III: 0, IV: 0, V: 0, VI: 0 }
  for (const p of ps) if (oficiales.has(p.id)) pesos[bloque(p)]++
  const cupo = repartir(pesos, Math.min(total, ps.length))
  const elegidas: Pregunta[] = []
  const resto: Pregunta[] = []
  for (const b of Object.keys(cupo) as BloqueId[]) {
    const cola = barajar(ps.filter((p) => bloque(p) === b), azar).sort((x, y) => Number(vistas.has(x.id)) - Number(vistas.has(y.id)))
    elegidas.push(...cola.slice(0, cupo[b]))
    resto.push(...cola.slice(cupo[b]))
  }
  elegidas.push(...resto.slice(0, Math.min(total, ps.length) - elegidas.length))
  const orden = 'I II III IV V VI'.split(' ')
  return elegidas.sort((x, y) => orden.indexOf(bloque(x)) - orden.indexOf(bloque(y)))
}
