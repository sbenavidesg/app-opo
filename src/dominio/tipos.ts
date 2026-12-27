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
export interface ProgresoTema { tema: string; estado: EstadoTema; actualizado: number }
/** Aparte del estado, para que marcar un tema en un dispositivo no pise lo escrito en otro. */
export interface Nota { tema: string; texto: string }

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
  /** Bloques de sus preguntas. Las sesiones antiguas no lo llevan. */
  bloques?: BloqueId[]
  fin: number | null
}
/** Una fila por pregunta corregida. `acierto: null` = en blanco. */
export interface Intento {
  /** «sesión:pregunta», igual en todos los dispositivos. */
  id: string; sesion: string; pregunta: string; tema: string; acierto: boolean | null; fecha: number }
export interface Reporte { pregunta: string; motivo: string; fecha: number }
export interface Ajustes {
  id: 'unico'
  fechaExamen: string
  fechaOficial: boolean
  /** Minutos de estudio de lunes a domingo. */
  minutos: number[]
  /** Días sin estudio, como «2027-01-06». */
  bloqueados: string[]
}

export type TipoTarea = 'estudio' | 'refuerzo' | 'test' | 'repaso' | 'simulacro'
export interface Tarea {
  id: string
  tipo: TipoTarea
  tema?: string
  minutos: number
  /** Con esta parte se completa el estudio del tema. */
  ultima?: boolean
}
/** Lo que se propuso ese día. Sirve para saber después qué se movió. */
export interface Dia { fecha: string; propuestas: Tarea[] }
/** `id` = «fecha|id de la tarea». */
export interface Hecha { id: string; fecha: string; tarea: Tarea }
export interface Consulta { id: string; tema: string; origen: string; pregunta: string; respuesta: string; modelo: string; fecha: number }
