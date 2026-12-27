import { porTema, temasFlojos } from './avance'
import type { Ajustes, BloqueId, Hecha, Intento, ProgresoTema, Tarea, Tema } from './tipos'

/** Minutos orientativos por tema. IV, V y VI llevan más porque también entran en el caso práctico. */
export const MINUTOS_TEMA: Record<BloqueId, number> = { IV: 180, V: 160, VI: 160, I: 110, II: 100, III: 100 }
const PRIORIDAD: BloqueId[] = ['IV', 'V', 'VI', 'I', 'II', 'III']
export const DIAS_REPASO = 28
/** Si falta tiempo se recorta cada tema, pero no más de la mitad. */
const RECORTE_MAXIMO = 0.5

export interface DiaPlan { fecha: string; tareas: Tarea[]; repaso: boolean }
export interface Plan {
  dias: DiaPlan[]
  /** Parte del tiempo recomendado por tema que cabe hasta el repaso final, de 0 a 1. */
  cabe: number
  /** Temas que no llegan a estudiarse ni recortando. */
  fuera: number
  inicioRepaso: string
}

const utc = (f: string) => { const [a, m, d] = f.split('-').map(Number) as [number, number, number]; return Date.UTC(a, m - 1, d) }
export const sumarDias = (f: string, n: number) => new Date(utc(f) + n * 86_400_000).toISOString().slice(0, 10)
export const diasEntre = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86_400_000)
/** 0 = lunes. */
export const diaSemana = (f: string) => (new Date(utc(f)).getUTCDay() + 6) % 7
export const aFecha = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** Número que sigue al de una tarea ya hecha. Contarlas no vale, porque se puede desmarcar una intermedia. */
const siguiente = (t: Tarea) => Number(t.id.split(':')[2]) + 1
const a5 = (n: number) => Math.round(n / 5) * 5

export const minutosDe = (f: string, a: Pick<Ajustes, 'minutos' | 'bloqueados'>) => (a.bloqueados.includes(f) ? 0 : (a.minutos[diaSemana(f)] ?? 0))

/**
 * Reparte lo que queda entre los días que quedan. No guarda nada: como parte siempre de lo que está hecho hoy,
 * lo que no se hizo ayer vuelve a colocarse solo.
 */
export function planificar({ temas, progreso, intentos, hechas, ajustes, hoy }: {
  temas: Tema[]; progreso: ProgresoTema[]; intentos: Intento[]; hechas: Hecha[]; ajustes: Ajustes; hoy: string
}): Plan {
  const examen = ajustes.fechaExamen
  const inicioRepaso = sumarDias(examen, -DIAS_REPASO)
  const total = Math.max(0, diasEntre(hoy, examen))
  const fechas = Array.from({ length: total }, (_, i) => sumarDias(hoy, i))
  const hechasEl = new Map<string, Hecha[]>()
  for (const h of hechas) hechasEl.set(h.fecha, [...(hechasEl.get(h.fecha) ?? []), h])
  const gastado = (f: string) => (hechasEl.get(f) ?? []).reduce((n, h) => n + h.tarea.minutos, 0)
  // El día antes del examen se deja libre.
  const libres = (f: string) => (f === sumarDias(examen, -1) ? 0 : Math.max(0, minutosDe(f, ajustes) - gastado(f)))

  const estado = new Map(progreso.map((p) => [p.tema, p.estado]))
  const estudiado = new Map<string, { minutos: number; partes: number }>()
  for (const { tarea } of hechas) {
    if (tarea.tipo !== 'estudio') continue
    const e = estudiado.get(tarea.tema!) ?? { minutos: 0, partes: 0 }
    estudiado.set(tarea.tema!, { minutos: e.minutos + tarea.minutos, partes: Math.max(e.partes, siguiente(tarea)) })
  }
  const orden = (t: Tema) => PRIORIDAD.indexOf(t.bloque) * 100 + t.numero
  const porEstudiar = temas
    .filter((t) => !['repasado', 'dominado'].includes(estado.get(t.id) ?? ''))
    .sort((a, b) => Number(estado.get(b.id) === 'en-curso') - Number(estado.get(a.id) === 'en-curso') || orden(a) - orden(b))

  const enRepaso = (f: string) => f >= inicioRepaso
  const semanaDe = (f: string) => sumarDias(f, -diaSemana(f))
  const yaHecho = (tipo: Tarea['tipo'], f: string) => hechas.some((h) => h.tarea.tipo === tipo && semanaDe(h.fecha) === semanaDe(f))

  // El primer día se empieza estudiando, no con un test de lo que aún no se ha visto.
  const empezado = hechas.length > 0 || progreso.some((p) => p.estado !== 'sin-empezar')

  // Tareas fijas: test semanal, un simulacro por semana al final y un refuerzo por cada tema flojo.
  const fijas = new Map<string, Tarea[]>()
  for (const lunes of new Set(fechas.map(semanaDe))) {
    // El día con más tiempo de los que quedan esa semana, para que un día libre o perdido no se lleve el test.
    const f = fechas.filter((x) => semanaDe(x) === lunes && libres(x) >= 30).sort((a, b) => minutosDe(b, ajustes) - minutosDe(a, ajustes) || a.localeCompare(b))[0]
    if (!f) continue
    if (enRepaso(f)) { if (lunes !== semanaDe(examen) && !yaHecho('simulacro', f)) fijas.set(f, [{ id: 'simulacro', tipo: 'simulacro', minutos: 100 }]) }
    else if (minutosDe(f, ajustes) >= 60 && !yaHecho('test', f) && (empezado || f !== hoy)) fijas.set(f, [{ id: 'test', tipo: 'test', minutos: 30 }])
  }
  const flojos = temasFlojos(temas, intentos).map((x) => x.tema)
    .filter((t) => !hechas.some((h) => h.tarea.tipo === 'refuerzo' && h.tarea.tema === t.id && diasEntre(h.fecha, hoy) < 7))
  for (const f of fechas) {
    if (!flojos.length || enRepaso(f)) break
    if (libres(f) < 30 || hechasEl.get(f)?.some((h) => h.tarea.tipo === 'refuerzo')) continue
    const t = flojos.shift()!
    fijas.set(f, [{ id: `refuerzo:${t.id}`, tipo: 'refuerzo', tema: t.id, minutos: 30 }, ...(fijas.get(f) ?? [])])
  }

  const hueco = (f: string) => Math.max(0, libres(f) - (fijas.get(f) ?? []).reduce((n, t) => n + t.minutos, 0))
  const disponible = fechas.filter((f) => !enRepaso(f)).reduce((n, f) => n + hueco(f), 0)
  const falta = (t: Tema, parte: number) => Math.max(30, a5(MINUTOS_TEMA[t.bloque] * parte) - (estudiado.get(t.id)?.minutos ?? 0))
  const necesario = porEstudiar.reduce((n, t) => n + falta(t, 1), 0)
  const cabe = necesario ? Math.min(1, disponible / necesario) : 1
  const parte = Math.max(RECORTE_MAXIMO, cabe)
  const cola = porEstudiar.map((t) => ({ t, minutos: falta(t, parte), partes: estudiado.get(t.id)?.partes ?? 0 }))

  // Para repasar: primero donde menos se acierta. Lo que no tiene respuestas queda en medio.
  const marcador = porTema(intentos)
  const nota = (t: Tema) => { const m = marcador.get(t.id); return m?.contestadas ? m.aciertos / m.contestadas : 0.65 }
  const vueltas = new Map<string, number>()
  for (const h of hechas) if (h.tarea.tipo === 'repaso') vueltas.set(h.tarea.tema!, Math.max(vueltas.get(h.tarea.tema!) ?? 0, siguiente(h.tarea)))
  const paraRepasar = [...temas].sort((a, b) => nota(a) - nota(b) || orden(a) - orden(b))

  const dias = fechas.map((fecha): DiaPlan => {
    const tareas = [...(fijas.get(fecha) ?? [])]
    let queda = hueco(fecha)
    while (cola.length && queda >= 15) {
      const c = cola[0]!
      let m = Math.min(c.minutos, queda, 60)
      if (c.minutos - m < 15) m = c.minutos
      const ultima = m >= c.minutos
      tareas.push({ id: `estudio:${c.t.id}:${c.partes++}`, tipo: 'estudio', tema: c.t.id, minutos: m, ...(ultima && { ultima }) })
      c.minutos -= m
      queda -= m
      if (ultima) cola.shift()
    }
    while (!cola.length && queda >= 15) {
      const t = paraRepasar.reduce((a, b) => ((vueltas.get(b.id) ?? 0) < (vueltas.get(a.id) ?? 0) ? b : a))
      const n = vueltas.get(t.id) ?? 0
      const m = Math.min(queda, 30)
      vueltas.set(t.id, n + 1)
      tareas.push({ id: `repaso:${t.id}:${n}`, tipo: 'repaso', tema: t.id, minutos: m })
      queda -= m
    }
    return { fecha, tareas, repaso: enRepaso(fecha) }
  })
  return { dias, cabe, fuera: cola.length, inicioRepaso }
}
