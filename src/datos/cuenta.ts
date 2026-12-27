export interface Cuenta { usuario: string; rol: 'alumna' | 'admin' }

/** Cuenta abierta en este navegador, o `null` si no hay ninguna. */
export function leerCuenta(): Cuenta | null {
  try {
    return JSON.parse(globalThis.localStorage?.getItem('cuenta') ?? 'null') as Cuenta | null
  } catch {
    return null
  }
}
export const cuenta = leerCuenta()

/** Cada cuenta tiene su propia base de datos local, así que al cambiar hay que volver a cargar la app. */
export function abrirCuenta(c: Cuenta) {
  if (cuenta?.usuario === c.usuario && cuenta.rol === c.rol) return false
  localStorage.setItem('cuenta', JSON.stringify(c))
  location.reload()
  return true
}

export class ErrorApi extends Error {
  constructor(readonly estado: number, readonly codigo: string) { super(codigo) }
}
/** Lanza `ErrorApi` si el servidor contesta con un error y `TypeError` si no hay conexión. */
export async function pedir<T>(ruta: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(`api/${ruta}`, cuerpo === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) })
  if (!r.headers.get('content-type')?.startsWith('application/json')) throw new ErrorApi(r.status, r.ok || r.status === 404 ? 'sin-servidor' : 'servidor')
  const datos = (await r.json()) as T & { error?: string }
  if (!r.ok) throw new ErrorApi(r.status, datos.error ?? 'servidor')
  return datos
}
