import { INSTRUCCIONES, MODELOS } from '../dominio/consulta'
import { cuenta } from './cuenta'

/** La clave se queda en este navegador: no va al servidor ni a la copia de seguridad. */
const CLAVE = `gemini:${cuenta?.usuario ?? ''}`
const MODELO = `${CLAVE}:modelo`
export const leerClave = () => localStorage.getItem(CLAVE) ?? ''
export const guardarClave = (c: string) => (c.trim() ? localStorage.setItem(CLAVE, c.trim()) : localStorage.removeItem(CLAVE))
export const leerModelo = (): string => localStorage.getItem(MODELO) ?? MODELOS[0].id
export const guardarModelo = (m: string) => localStorage.setItem(MODELO, m)

interface RespuestaGemini {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]
  error?: { message?: string; details?: { reason?: string }[] }
}

const llamar = (modelo: string, clave: string, texto: string, pensar: boolean) =>
  fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': clave },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: INSTRUCCIONES }] },
      contents: [{ role: 'user', parts: [{ text: texto }] }],
      ...(pensar && { generationConfig: { thinkingConfig: { thinkingLevel: 'medium' } } }),
    }),
    signal: AbortSignal.timeout(60_000),
  })

/** Devuelve el texto o lanza un `Error` cuyo mensaje se puede enseñar tal cual. */
export async function preguntarAGemini(texto: string, clave = leerClave(), modelo = leerModelo()): Promise<string> {
  let r: Response
  let datos: RespuestaGemini
  try {
    r = await llamar(modelo, clave, texto, true)
    datos = (await r.json()) as RespuestaGemini
    const claveMala = datos.error?.details?.some((d) => d.reason === 'API_KEY_INVALID')
    if (r.status === 400 && !claveMala) {
      // Hay modelos que no admiten elegir cuánto razonan.
      r = await llamar(modelo, clave, texto, false)
      datos = (await r.json()) as RespuestaGemini
    }
  } catch {
    throw new Error('No se ha podido conectar con Gemini. Comprueba la conexión y prueba otra vez.')
  }
  if (datos.error?.details?.some((d) => d.reason === 'API_KEY_INVALID') || r.status === 401 || r.status === 403) throw new Error('Gemini no acepta la clave. Revísala en Ajustes.')
  if (r.status === 429) throw new Error('Has llegado al límite gratuito de Gemini. Espera un minuto; si sigue igual, vuelve mañana.')
  if (r.status === 404) throw new Error('Ese modelo de Gemini ya no está disponible. Elige otro en Ajustes.')
  if (!r.ok) throw new Error('Gemini no responde ahora mismo. Prueba dentro de un rato.')
  const salida = datos.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim()
  if (!salida) throw new Error('Gemini no ha dado respuesta. Prueba a preguntarlo de otra forma.')
  return salida
}
