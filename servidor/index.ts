/// <reference types="@cloudflare/workers-types" />
/**
 * API mínima: acceso con clave y copia de los registros de cada cuenta.
 * Las cuentas no están en el código. Van en el secreto USUARIOS, separadas por espacios: usuario:clave:rol (alumna o admin).
 * La clave de Gemini va en el secreto GEMINI_API_KEY.
 */
import { preguntar } from './gemini'

export interface Entorno { DB: D1Database; ASSETS: { fetch(r: Request): Promise<Response> }; USUARIOS?: string; GEMINI_API_KEY?: string }
interface Cuenta { usuario: string; clave: string; rol: 'alumna' | 'admin' }
interface Cambio { tabla: string; clave: string; datos: string | null }

const TABLAS = new Set(['progreso', 'sesiones', 'resultados', 'reportes', 'ajustes', 'notas', 'dias', 'hechas', 'consultas'])
/** Filas por respuesta, para no pasar del tiempo de cálculo del plan gratuito. */
const PAGINA = 1500
const MAX_CAMBIOS = 500
const DIA = 86_400_000
const DURACION = 180 * DIA
const COOKIE = '__Host-sesion'

const json = (datos: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(datos), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } })
const error = (status: number, codigo: string) => json({ error: codigo }, status)

async function huella(texto: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

/** La clave puede llevar «:», pero no espacios. */
export function leerCuentas(texto = ''): Cuenta[] {
  return texto.split(/\s+/).flatMap((linea): Cuenta[] => {
    const partes = linea.split(':')
    if (partes.length < 3) return []
    const rol = partes.at(-1)!.trim()
    const usuario = partes[0]!.trim().toLowerCase()
    const clave = partes.slice(1, -1).join(':')
    return usuario && clave && (rol === 'alumna' || rol === 'admin') ? [{ usuario, clave, rol }] : []
  })
}

const preparada: WeakSet<object> = new WeakSet()
async function preparar(db: D1Database) {
  if (preparada.has(db)) return
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS registros (usuario TEXT NOT NULL, tabla TEXT NOT NULL, clave TEXT NOT NULL, datos TEXT, version INTEGER NOT NULL, fecha INTEGER NOT NULL, PRIMARY KEY (usuario, tabla, clave)) WITHOUT ROWID'),
    db.prepare('CREATE INDEX IF NOT EXISTS registros_version ON registros (usuario, version)'),
    db.prepare('CREATE TABLE IF NOT EXISTS accesos (huella TEXT PRIMARY KEY, usuario TEXT NOT NULL, credencial TEXT NOT NULL, caduca INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS fallos (origen TEXT NOT NULL, usuario TEXT NOT NULL, fecha INTEGER NOT NULL)'),
  ])
  preparada.add(db)
}

const credencial = (c: Cuenta) => huella(`${c.usuario}:${c.clave}:${c.rol}`)
const token = (r: Request) => r.headers.get('cookie')?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
const galleta = (valor: string, segundos: number) => `${COOKIE}=${valor}; Path=/; Max-Age=${segundos}; HttpOnly; Secure; SameSite=Strict`

async function quien(r: Request, db: D1Database, cuentas: Cuenta[]): Promise<Cuenta | null> {
  const t = token(r)
  if (!t) return null
  const fila = await db.prepare('SELECT usuario, credencial FROM accesos WHERE huella = ? AND caduca > ?').bind(await huella(t), Date.now()).first<{ usuario: string; credencial: string }>()
  const cuenta = fila && cuentas.find((c) => c.usuario === fila.usuario)
  // Cambiar la clave en Cloudflare cierra los accesos abiertos con la anterior.
  return cuenta && (await credencial(cuenta)) === fila.credencial ? cuenta : null
}

async function entrar(r: Request, db: D1Database, cuentas: Cuenta[]) {
  const { usuario, clave } = (await r.json()) as { usuario?: unknown; clave?: unknown }
  if (typeof usuario !== 'string' || typeof clave !== 'string' || usuario.length > 100 || clave.length > 200) return error(400, 'datos')
  const nombre = usuario.trim().toLowerCase()
  const origen = r.headers.get('cf-connecting-ip') ?? 'local'
  const ahora = Date.now()
  const n = await db.prepare('SELECT SUM(origen = ?1 AND fecha > ?3) AS mios, SUM(usuario = ?2) AS suyos FROM fallos WHERE fecha > ?4')
    .bind(origen, nombre, ahora - DIA / 96, ahora - DIA / 24).first<{ mios: number | null; suyos: number | null }>()
  if ((n?.mios ?? 0) >= 10 || (n?.suyos ?? 0) >= 500) return error(429, 'espera')
  const cuenta = cuentas.find((c) => c.usuario === nombre)
  // Se comparan huellas, y también si el usuario no existe, para no dar pistas con el tiempo de respuesta.
  const [a, b] = await Promise.all([huella(clave), huella(cuenta?.clave ?? crypto.randomUUID())])
  if (!cuenta || a !== b) {
    await db.batch([
      db.prepare('INSERT INTO fallos (origen, usuario, fecha) VALUES (?, ?, ?)').bind(origen, nombre, ahora),
      db.prepare('DELETE FROM fallos WHERE fecha < ?').bind(ahora - DIA),
    ])
    return error(401, 'clave')
  }
  const t = `${crypto.randomUUID()}${crypto.randomUUID()}`
  await db.batch([
    db.prepare('DELETE FROM accesos WHERE caduca < ?').bind(ahora),
    db.prepare('INSERT INTO accesos (huella, usuario, credencial, caduca) VALUES (?, ?, ?, ?)').bind(await huella(t), cuenta.usuario, await credencial(cuenta), ahora + DURACION),
  ])
  return json({ usuario: cuenta.usuario, rol: cuenta.rol }, 200, { 'set-cookie': galleta(t, DURACION / 1000) })
}

const valido = (c: Cambio) =>
  TABLAS.has(c?.tabla) && typeof c.clave === 'string' && c.clave.length > 0 && c.clave.length <= 200 &&
  (c.datos === null || (typeof c.datos === 'string' && c.datos.length <= 200_000))

/** Guarda los cambios y devuelve todo lo posterior a `desde`, en una sola transacción. */
async function sincronizar(db: D1Database, usuario: string, desde: number, cambios: Cambio[]) {
  const ordenes = [
    ...(cambios.length ? [db.prepare(`
      INSERT INTO registros (usuario, tabla, clave, datos, version, fecha)
      SELECT ?1, value ->> 'tabla', value ->> 'clave', value ->> 'datos', (SELECT COALESCE(MAX(version), 0) + 1 FROM registros WHERE usuario = ?1), ?3 FROM json_each(?2) WHERE true
      ON CONFLICT (usuario, tabla, clave) DO UPDATE SET
        -- Un test ya terminado en un dispositivo no vuelve a quedar a medias por otro que lo tenía abierto.
        datos = CASE WHEN registros.tabla = 'sesiones' AND registros.datos ->> 'fin' IS NOT NULL AND excluded.datos IS NOT NULL AND excluded.datos ->> 'fin' IS NULL
          THEN registros.datos ELSE excluded.datos END,
        version = excluded.version, fecha = excluded.fecha`).bind(usuario, JSON.stringify(cambios), Date.now())] : []),
    db.prepare('SELECT tabla, clave, datos, version FROM registros WHERE usuario = ? AND version > ? ORDER BY version LIMIT ?').bind(usuario, desde, PAGINA),
  ]
  let filas = (await db.batch<Cambio & { version: number }>(ordenes)).at(-1)!.results
  // Las filas de una misma versión van siempre juntas. Una versión nunca llena la página, porque MAX_CAMBIOS es menor.
  const mas = filas.length === PAGINA
  if (mas) filas = filas.filter((f) => f.version < filas.at(-1)!.version)
  return { version: filas.at(-1)?.version ?? desde, mas, cambios: filas.map(({ tabla, clave, datos }) => ({ tabla, clave, datos })) }
}

async function api(r: Request, e: Entorno): Promise<Response> {
  const { pathname, searchParams, origin } = new URL(r.url)
  const ruta = `${r.method} ${pathname}`
  const cuentas = leerCuentas(e.USUARIOS)
  if (!cuentas.length) return error(503, 'sin-configurar')
  if (r.method === 'POST') {
    const de = r.headers.get('origin')
    if ((de && de !== origin) || !r.headers.get('content-type')?.startsWith('application/json')) return error(403, 'origen')
    if (Number(r.headers.get('content-length') ?? 0) > 1_800_000) return error(413, 'tamano')
  }
  await preparar(e.DB)
  if (ruta === 'POST /api/entrar') return entrar(r, e.DB, cuentas)

  const yo = await quien(r, e.DB, cuentas)
  if (!yo) return error(401, 'entrar')
  if (ruta === 'GET /api/yo') return json({ usuario: yo.usuario, rol: yo.rol })
  if (ruta === 'POST /api/salir') {
    await e.DB.prepare('DELETE FROM accesos WHERE huella = ?').bind(await huella(token(r)!)).run()
    return json({}, 200, { 'set-cookie': galleta('', 0) })
  }
  if (ruta === 'POST /api/sincronizar') return cambiar(r, e.DB, yo.usuario)

  if (ruta === 'POST /api/gemini') {
    const { texto, modelo } = (await r.json()) as { texto?: unknown; modelo?: unknown }
    if (typeof texto !== 'string' || !texto || texto.length > 200_000 || typeof modelo !== 'string') return error(400, 'datos')
    const x = await preguntar(e.GEMINI_API_KEY, modelo, texto)
    return 'fallo' in x ? error(502, x.fallo) : json(x)
  }

  if (pathname.startsWith('/api/admin/')) {
    if (yo.rol !== 'admin') return error(403, 'permiso')
    if (ruta === 'GET /api/admin/usuarios') {
      const ultima = async (u: string) => (await e.DB.prepare('SELECT fecha FROM registros WHERE usuario = ? ORDER BY version DESC LIMIT 1').bind(u).first<{ fecha: number }>())?.fecha ?? null
      return json(await Promise.all(cuentas.filter((c) => c.rol === 'alumna').map(async (c) => ({ usuario: c.usuario, ultima: await ultima(c.usuario) }))))
    }
    const usuario = searchParams.get('usuario')
    if (!cuentas.some((c) => c.usuario === usuario && c.rol === 'alumna')) return error(404, 'usuario')
    if (ruta === 'GET /api/admin/datos') {
      const r = await sincronizar(e.DB, usuario!, Number(searchParams.get('desde')) || 0, [])
      return json({ ...r, cambios: r.cambios.map((c) => (c.datos !== null && (c.tabla === 'notas' || c.tabla === 'consultas') ? { ...c, datos: sinTextos(c.datos) } : c)) })
    }
    if (ruta === 'POST /api/admin/cambiar') { await cambiar(r, e.DB, usuario!); return json({}) }
  }
  return error(404, 'ruta')
}

/** Las notas y las dudas a la IA son personales: administración ve la actividad, no el texto. */
function sinTextos(datos: string) {
  const { texto, pregunta, respuesta, ...resto } = JSON.parse(datos) as Record<string, unknown>
  return JSON.stringify(resto)
}

class Rechazo extends Error {
  constructor(readonly estado: number, readonly codigo: string) { super(codigo) }
}
async function cambiar(r: Request, db: D1Database, cuenta: string) {
  const { usuario, desde, cambios } = (await r.json()) as { usuario?: unknown; desde?: unknown; cambios?: unknown }
  // Otra pestaña puede haber entrado con otra cuenta: los datos de una no van nunca a la otra.
  if (usuario !== cuenta) throw new Rechazo(409, 'otra-cuenta')
  if (!Number.isInteger(desde) || !Array.isArray(cambios) || cambios.length > MAX_CAMBIOS || !cambios.every(valido)) throw new Rechazo(400, 'datos')
  return json(await sincronizar(db, cuenta, desde as number, cambios))
}

export default {
  async fetch(r: Request, e: Entorno): Promise<Response> {
    if (!new URL(r.url).pathname.startsWith('/api/')) return e.ASSETS.fetch(r)
    try {
      return await api(r, e)
    } catch (x) {
      if (x instanceof Rechazo) return error(x.estado, x.codigo)
      if (x instanceof SyntaxError) return error(400, 'datos')
      console.error(x)
      return error(500, 'servidor')
    }
  },
}
