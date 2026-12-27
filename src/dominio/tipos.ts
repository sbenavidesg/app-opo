export type BloqueId = 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI'
export interface Bloque { id: BloqueId; titulo: string }
export interface Referencia {
  norma: string
  /** Rótulo del precepto, p. ej. «Artículo 48». */
  articulo: string
  url: string
  /** Texto literal, para poder leerlo sin conexión. */
  extracto?: string
}
export interface Tema { id: string; bloque: BloqueId; numero: number; titulo: string; lecturas: Referencia[] }
export interface Norma { titulo: string; corto: string; url: string }

export interface Pregunta {
  id: string
  tema: string
  enunciado: string
  opciones: [string, string, string, string]
  /** `null` solo si el tribunal anuló la pregunta. */
  respuesta: 'a' | 'b' | 'c' | 'd' | null
  explicacion: string
  referencias: Referencia[]
  /** Fecha en que se cotejó con el texto oficial, o `null` si solo consta la plantilla. */
  comprobada: string | null
  origen: 'oficial' | 'generada'
  estado: 'vigente' | 'anulada' | 'desactualizada'
  aviso?: string
}
export interface Examen { id: string; titulo: string; orden: string[]; reservas: string[]; anuladas: string[] }

export type EstadoTema = 'sin-empezar' | 'en-curso' | 'repasado' | 'dominado'
export interface ProgresoTema { tema: string; estado: EstadoTema; notas: string; actualizado: number }

export type TipoSesion = 'test' | 'simulacro' | 'examen'
/** Opción elegida por posición (0 a 3); si falta, está en blanco. */
export type Respuestas = Record<string, number>
export interface Sesion {
  id: string
  tipo: TipoSesion
  titulo: string
  preguntas: string[]
  respuestas: Respuestas
  marcadas: string[]
  indice: number
  inicio: number
  /** Tiempo con la app abierta, en milisegundos. */
  transcurrido: number
  limiteMin: number | null
  examen: string | null
  fin: number | null
}
/** Una fila por pregunta corregida. `acierto: null` = en blanco. */
export interface Intento { id?: number; sesion: string; pregunta: string; tema: string; acierto: boolean | null; fecha: number }
export interface Reporte { pregunta: string; motivo: string; fecha: number }
export interface Ajustes { id: 'unico'; fechaExamen: string; fechaOficial: boolean }
