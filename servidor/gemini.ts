import { INSTRUCCIONES, MODELOS } from '../src/dominio/consulta'

interface RespuestaGemini {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]
  error?: { message?: string; details?: { reason?: string }[] }
}
/** Motivos por los que una consulta no sale. La app tiene un mensaje para cada uno. */
export type FalloGemini = 'gemini-sin-clave' | 'gemini-clave' | 'gemini-limite' | 'gemini-modelo' | 'gemini-region' | 'gemini-conexion' | 'gemini-vacia'

/** Manda la consulta con la clave guardada en Cloudflare, que nunca llega al navegador. */
export async function preguntar(clave: string | undefined, modelo: string, texto: string): Promise<{ respuesta: string } | { fallo: FalloGemini }> {
  if (!clave?.trim()) return { fallo: 'gemini-sin-clave' }
  if (!MODELOS.some((m) => m.id === modelo)) return { fallo: 'gemini-modelo' }
  const llamar = async (pensar: boolean) => {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': clave.trim() },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: INSTRUCCIONES }] },
        contents: [{ role: 'user', parts: [{ text: texto }] }],
        ...(pensar && { generationConfig: { thinkingConfig: { thinkingLevel: 'medium' } } }),
      }),
      signal: AbortSignal.timeout(60_000),
    })
    const datos = (await r.json()) as RespuestaGemini
    return { r, datos, claveMala: !!datos.error?.details?.some((d) => d.reason === 'API_KEY_INVALID'), region: /location is not supported/i.test(datos.error?.message ?? '') }
  }
  try {
    let x = await llamar(true)
    // Hay modelos que no admiten elegir cuánto razonan.
    if (x.r.status === 400 && !x.claveMala && !x.region) x = await llamar(false)
    if (x.region) return { fallo: 'gemini-region' }
    if (x.claveMala || x.r.status === 401 || x.r.status === 403) return { fallo: 'gemini-clave' }
    if (x.r.status === 429) return { fallo: 'gemini-limite' }
    if (x.r.status === 404) return { fallo: 'gemini-modelo' }
    if (!x.r.ok) return { fallo: 'gemini-conexion' }
    const respuesta = x.datos.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim()
    return respuesta ? { respuesta } : { fallo: 'gemini-vacia' }
  } catch {
    return { fallo: 'gemini-conexion' }
  }
}
