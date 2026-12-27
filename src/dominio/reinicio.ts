import type { BloqueId, Consulta, Dia, Hecha, Intento, Nota, ProgresoTema, Sesion } from './tipos'

export interface Registro { tabla: string; clave: string; datos: unknown }

/**
 * Lo que hay que cambiar para dejar un bloque como el primer día. Los test que mezclan bloques se conservan en
 * el historial, pero sus respuestas de este bloque dejan de contar.
 */
export function cambiosAlReiniciar(bloque: BloqueId, registros: Registro[], conNotas: boolean): Registro[] {
  const suyo = (tema: string | undefined) => tema?.startsWith(`${bloque}-`) ?? false
  const temaDe = new Map(registros.filter((r) => r.tabla === 'resultados').map((r) => { const i = r.datos as Intento; return [i.id, i.tema] }))
  const borrar = ({ tabla, clave }: Registro): Registro[] => [{ tabla, clave, datos: null }]
  return registros.flatMap((r): Registro[] => {
    switch (r.tabla) {
      case 'progreso': return suyo((r.datos as ProgresoTema).tema) ? borrar(r) : []
      case 'notas': return conNotas && suyo((r.datos as Nota).tema) ? borrar(r) : []
      case 'resultados': return suyo((r.datos as Intento).tema) ? borrar(r) : []
      case 'hechas': return suyo((r.datos as Hecha).tarea.tema) ? borrar(r) : []
      case 'consultas': return suyo((r.datos as Consulta).tema) ? borrar(r) : []
      case 'dias': {
        const d = r.datos as Dia
        const quedan = d.propuestas.filter((t) => !suyo(t.tema))
        return quedan.length < d.propuestas.length ? [{ ...r, datos: { ...d, propuestas: quedan } }] : []
      }
      case 'sesiones': {
        const s = r.datos as Sesion
        // Cada sesión terminada tiene sus resultados; así no hace falta el temario para saber de qué bloque es.
        const temas = s.preguntas.map((p) => temaDe.get(`${s.id}:${p}`)).filter((t) => t !== undefined)
        const soloSuya = temas.length ? temas.every(suyo) : s.bloques?.length === 1 && s.bloques[0] === bloque
        return soloSuya ? borrar(r) : []
      }
      default: return []
    }
  })
}
