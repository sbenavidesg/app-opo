import { MODELOS } from '../dominio/consulta'
import { cuenta, ErrorApi, pedir } from './cuenta'

const MODELO = `gemini:${cuenta?.usuario ?? ''}:modelo`
export const leerModelo = (): string => MODELOS.find((m) => m.id === localStorage.getItem(MODELO))?.id ?? MODELOS[0].id
export const guardarModelo = (m: string) => localStorage.setItem(MODELO, m)
// Antes la clave se guardaba en cada dispositivo. Ahora está solo en Cloudflare.
globalThis.localStorage?.removeItem(`gemini:${cuenta?.usuario ?? ''}`)

const FALLOS: Record<string, string> = {
  'gemini-sin-clave': 'Falta la clave de Gemini. Quien administra la app tiene que añadirla en Cloudflare con el nombre GEMINI_API_KEY.',
  'gemini-clave': 'Gemini no acepta la clave guardada en Cloudflare. Quien administra la app tiene que revisarla.',
  'gemini-limite': 'Se ha llegado al límite gratuito de Gemini. Espera un minuto; si sigue igual, vuelve mañana.',
  'gemini-modelo': 'Ese modelo de Gemini ya no está disponible. Elige otro en Ajustes.',
  'gemini-region': 'Google no admite consultas desde el servidor que ha tocado esta vez. Prueba otra vez dentro de un rato.',
  'gemini-vacia': 'Gemini no ha dado respuesta. Prueba a preguntarlo de otra forma.',
  entrar: 'Vuelve a entrar en tu cuenta para preguntar.',
}

/** Devuelve el texto o lanza un `Error` cuyo mensaje se puede enseñar tal cual. */
export async function preguntarAGemini(texto: string, modelo = leerModelo()): Promise<string> {
  try {
    return (await pedir<{ respuesta: string }>('gemini', { texto, modelo })).respuesta
  } catch (e) {
    if (e instanceof ErrorApi) throw new Error(FALLOS[e.codigo] ?? 'Gemini no responde ahora mismo. Prueba dentro de un rato.')
    throw new Error('No hay conexión. Compruébala y prueba otra vez.')
  }
}
