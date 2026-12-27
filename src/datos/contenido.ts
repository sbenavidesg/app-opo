import type { Bloque, BloqueId, Examen, Norma, Pregunta, Tema } from '../dominio/tipos'
import temario from '../../contenido/temario.json'
import normasJson from '../../contenido/normas.json'

const carpetaPreguntas = import.meta.glob<Pregunta[]>('../../contenido/preguntas/*.json', { eager: true, import: 'default' })
const carpetaExamenes = import.meta.glob<Examen>('../../contenido/examenes/*.json', { eager: true, import: 'default' })

export const bloques = temario.bloques as Bloque[]
export const temas = temario.temas as Tema[]
export const normas = normasJson as Record<string, Norma>
export const preguntas = Object.values(carpetaPreguntas).flat()
export const examenes = Object.values(carpetaExamenes).sort((a, b) => a.id.localeCompare(b.id))

export const preguntaPorId = new Map(preguntas.map((p) => [p.id, p]))
export const temaPorId = new Map(temas.map((t) => [t.id, t]))
export const bloquePorId = new Map(bloques.map((b) => [b.id, b]))
export const temasDe = (b: BloqueId) => temas.filter((t) => t.bloque === b)
