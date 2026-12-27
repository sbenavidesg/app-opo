import 'fake-indexeddb/auto'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import servidor, { type Entorno, leerCuentas } from '../servidor/index'
import { crearSesion, db, guardarEstado, reiniciarBloque, terminarSesion } from '../src/datos/db'
import { type Enviar, pendientes, sincronizar } from '../src/datos/sincronizar'

/** Lo justo de la interfaz de D1 sobre SQLite en memoria. */
function d1() {
  const sql = new DatabaseSync(':memory:')
  const orden = (texto: string, ps: unknown[] = []) => {
    const correr = () => {
      const o = sql.prepare(texto)
      return { results: /^\s*(SELECT)/i.test(texto) ? o.all(...(ps as [])) : (o.run(...(ps as [])), []) }
    }
    return { bind: (...x: unknown[]) => orden(texto, x), correr, all: async () => correr(), run: async () => correr(), first: async () => correr().results[0] ?? null }
  }
  return {
    prepare: (t: string) => orden(t),
    batch: async (os: ReturnType<typeof orden>[]) => {
      sql.exec('BEGIN')
      try { const r = os.map((o) => o.correr()); sql.exec('COMMIT'); return r } catch (e) { sql.exec('ROLLBACK'); throw e }
    },
  }
}
let entorno: Entorno
const llamar = async (ruta: string, cuerpo?: unknown, cookie = '', extra: Record<string, string> = {}) =>
  servidor.fetch(new Request(`https://app.test/api/${ruta}`, cuerpo === undefined ? { headers: { cookie } } : { method: 'POST', headers: { 'content-type': 'application/json', cookie, ...extra }, body: JSON.stringify(cuerpo) }), entorno)
const entrar = async (usuario: string, clave: string) => (await llamar('entrar', { usuario, clave })).headers.get('set-cookie')?.split(';')[0] ?? ''
const dispositivo = (cookie: string) => async (c: object) => { const r = await llamar('sincronizar', { usuario: 'ana', ...c }, cookie); expect(r.status).toBe(200); return r.json() }
const vaciar = async () => { await Promise.all(db.tables.map((t) => t.clear())) }

beforeEach(async () => {
  entorno = { DB: d1() as unknown as D1Database, ASSETS: { fetch: async () => new Response('web') }, USUARIOS: 'ana:una:clave:alumna jefa:otra:admin' }
  await vaciar()
})

afterEach(() => { vi.unstubAllGlobals() })

it('lee las cuentas y descarta las mal escritas', () => {
  expect(leerCuentas('Ana:a:b:alumna\r\n\nmal x::admin  y:z:otro')).toEqual([{ usuario: 'ana', clave: 'a:b', rol: 'alumna' }])
})

it('sin cuentas configuradas lo dice, y fuera de la API sirve la web', async () => {
  entorno.USUARIOS = undefined
  expect((await llamar('yo')).status).toBe(503)
  expect(await (await servidor.fetch(new Request('https://app.test/'), entorno)).text()).toBe('web')
})

it('entra con la clave buena, rechaza la mala y frena tras diez fallos', async () => {
  expect((await llamar('yo')).status).toBe(401)
  const c = await entrar(' Ana', 'una:clave')
  expect(await (await llamar('yo', undefined, c)).json()).toEqual({ usuario: 'ana', rol: 'alumna' })
  for (let i = 0; i < 10; i++) expect((await llamar('entrar', { usuario: 'ana', clave: 'x' })).status).toBe(401)
  expect((await llamar('entrar', { usuario: 'ana', clave: 'una:clave' })).status).toBe(429)
  expect((await llamar('yo', undefined, c)).status).toBe(200)
})

it('salir y cambiar la clave cierran el acceso', async () => {
  const c = await entrar('ana', 'una:clave')
  await llamar('salir', {}, c)
  expect((await llamar('yo', undefined, c)).status).toBe(401)
  const d = await entrar('ana', 'una:clave')
  entorno.USUARIOS = 'ana:nueva:alumna'
  expect((await llamar('yo', undefined, d)).status).toBe(401)
})

it('la alumna no entra en administración y otra web no puede enviar órdenes', async () => {
  const c = await entrar('ana', 'una:clave')
  expect((await llamar('admin/usuarios', undefined, c)).status).toBe(403)
  expect((await llamar('admin/cambiar?usuario=ana', { usuario: 'ana', desde: 0, cambios: [] }, c)).status).toBe(403)
  expect((await llamar('sincronizar', { desde: 0, cambios: [] }, c, { origin: 'https://otra.test' })).status).toBe(403)
  expect((await llamar('sincronizar', { usuario: 'ana', desde: 0, cambios: [{ tabla: 'accesos', clave: 'x', datos: '{}' }] }, c)).status).toBe(400)
})

it('un segundo dispositivo recibe lo hecho en el primero, también los borrados', async () => {
  const enviar = dispositivo(await entrar('ana', 'una:clave')) as Enviar
  await guardarEstado('IV-01', 'repasado')
  await db.notas.put({ tema: 'IV-01', texto: 'ñ «nota»' })
  await db.reportes.put({ pregunta: 'p1', motivo: '', fecha: 1 })
  await sincronizar(enviar)
  expect(await pendientes()).toEqual([])
  await vaciar()
  await sincronizar(enviar)
  expect(await db.progreso.get('IV-01')).toMatchObject({ estado: 'repasado' })
  expect(await db.notas.get('IV-01')).toEqual({ tema: 'IV-01', texto: 'ñ «nota»' })
  await db.reportes.delete('p1')
  await sincronizar(enviar)
  await vaciar()
  await sincronizar(enviar)
  expect(await db.reportes.count()).toBe(0)
  expect(await db.progreso.count()).toBe(1)
})

const nota = (texto: string) => db.notas.put({ tema: 'IV-01', texto })
const leerNota = async () => (await db.notas.get('IV-01'))?.texto

it('lo que cambia mientras se sincroniza no se pierde', async () => {
  const enviar = dispositivo(await entrar('ana', 'una:clave')) as Enviar
  await nota('uno')
  let cambiada = false
  await sincronizar(async (c) => { const r = await enviar(c); if (c.cambios.length && !cambiada) { cambiada = true; await nota('dos') } return r })
  expect(await leerNota()).toBe('dos')
  expect(await pendientes()).toHaveLength(1)
})

it('las notas escritas en dos dispositivos sin conexión se conservan las dos', async () => {
  const enviar = dispositivo(await entrar('ana', 'una:clave')) as Enviar
  await nota('del iPad')
  await sincronizar(enviar)
  await vaciar()
  await nota('del ordenador')
  await sincronizar(enviar)
  expect(await leerNota()).toBe('del iPad\n\ndel ordenador')
  expect(await pendientes()).toEqual([])
})

it('una pestaña con otra cuenta no mezcla los datos', async () => {
  const c = await entrar('ana', 'una:clave')
  expect((await llamar('sincronizar', { usuario: 'jefa', desde: 0, cambios: [] }, c)).status).toBe(409)
})

it('baja por páginas sin dejarse nada', async () => {
  const enviar = dispositivo(await entrar('ana', 'una:clave')) as Enviar
  await db.reportes.bulkPut(Array.from({ length: 3300 }, (_, i) => ({ pregunta: `p${i}`, motivo: '', fecha: i })))
  await sincronizar(enviar)
  await vaciar()
  let veces = 0
  await sincronizar((c) => { veces++; return enviar(c) })
  expect(await db.reportes.count()).toBe(3300)
  expect(veces).toBeGreaterThan(2)
})

it('un test terminado no vuelve a quedar a medias por otro dispositivo', async () => {
  const enviar = dispositivo(await entrar('ana', 'una:clave')) as Enviar
  const id = await crearSesion({ tipo: 'test', titulo: 't', preguntas: ['of-2026-05-001'], limiteMin: null, examen: null })
  const abierta = (await db.sesiones.get(id))!
  await terminarSesion({ ...abierta, respuestas: { 'of-2026-05-001': 0 } })
  await sincronizar(enviar)
  await vaciar()
  await db.sesiones.put({ ...abierta, transcurrido: 5 })
  await sincronizar(enviar)
  expect((await db.sesiones.get(id))!.fin).not.toBeNull()
})

it('administración ve la actividad, pero no los textos, y puede cambiar los datos', async () => {
  const enviar = dispositivo(await entrar('ana', 'una:clave')) as Enviar
  await guardarEstado('IV-01', 'repasado')
  await nota('privada')
  await sincronizar(enviar)
  const j = await entrar('jefa', 'otra')
  expect(await (await llamar('admin/usuarios', undefined, j)).json()).toMatchObject([{ usuario: 'ana', ultima: expect.any(Number) }])
  const datos = await (await llamar('admin/datos?usuario=ana', undefined, j)).text()
  expect(datos).toContain('repasado')
  expect(datos).not.toContain('privada')
  expect((await llamar('admin/cambiar?usuario=ana', { usuario: 'ana', desde: 0, cambios: [{ tabla: 'progreso', clave: 'IV-01', datos: null }] }, j)).status).toBe(200)
  await sincronizar(enviar)
  expect(await db.progreso.get('IV-01')).toBeUndefined()
  expect(await leerNota()).toBe('privada')
})

it('reiniciar un bloque borra lo suyo y deja lo demás', async () => {
  const hacer = async (preguntas: string[]) => { const id = await crearSesion({ tipo: 'test', titulo: 't', preguntas, limiteMin: null, examen: null }); await terminarSesion({ ...(await db.sesiones.get(id))!, respuestas: Object.fromEntries(preguntas.map((p) => [p, 0])) }); return id }
  const { preguntas } = await import('../src/datos/contenido')
  const de = (b: string) => preguntas.filter((p) => p.tema.startsWith(`${b}-`) && p.respuesta).slice(0, 2).map((p) => p.id)
  const solo = await hacer(de('I'))
  const mixto = await hacer([...de('I'), ...de('II')])
  await db.notas.bulkPut([{ tema: 'I-01', texto: 'a' }, { tema: 'II-01', texto: 'b' }])
  await reiniciarBloque('I', false)
  expect(await db.notas.count()).toBe(2)
  await reiniciarBloque('I', true)
  expect(await db.notas.toCollection().primaryKeys()).toEqual(['II-01'])
  expect(await db.sesiones.get(solo)).toBeUndefined()
  expect(await db.sesiones.get(mixto)).toBeDefined()
  expect((await db.resultados.toArray()).every((i) => i.tema.startsWith('II-'))).toBe(true)
  expect(await db.resultados.count()).toBe(2)
})

it('Gemini se consulta desde el servidor, solo con cuenta, y la clave no sale de él', async () => {
  const consulta = { texto: 'duda', modelo: 'gemini-3.1-flash-lite' }
  const c = await entrar('ana', 'una:clave')
  expect(await (await llamar('gemini', consulta, c)).json()).toEqual({ error: 'gemini-sin-clave' })
  entorno.GEMINI_API_KEY = 'secreta'
  const google = vi.fn(async (_url: string, _o: RequestInit) => Response.json({ candidates: [{ content: { parts: [{ text: 'pienso', thought: true }, { text: 'Hola' }] } }] }))
  vi.stubGlobal('fetch', google)
  expect((await llamar('gemini', consulta)).status).toBe(401)
  expect(await (await llamar('gemini', { ...consulta, modelo: 'otro/../x' }, c)).json()).toEqual({ error: 'gemini-modelo' })
  expect(google).not.toHaveBeenCalled()
  expect(await (await llamar('gemini', consulta, c)).json()).toEqual({ respuesta: 'Hola' })
  expect(google.mock.calls[0]![1].headers).toMatchObject({ 'x-goog-api-key': 'secreta' })
})

it('distingue por qué falla Gemini, sin enseñar la clave', async () => {
  entorno.GEMINI_API_KEY = 'secreta'
  const c = await entrar('ana', 'una:clave')
  const casos: [number, object, string][] = [
    [400, { error: { message: 'secreta', details: [{ reason: 'API_KEY_INVALID' }] } }, 'gemini-clave'],
    [400, { error: { message: 'User location is not supported for the API use.' } }, 'gemini-region'],
    [429, { error: {} }, 'gemini-limite'],
    [500, { error: {} }, 'gemini-conexion'],
    [200, {}, 'gemini-vacia'],
  ]
  for (const [status, cuerpo, codigo] of casos) {
    vi.stubGlobal('fetch', async () => Response.json(cuerpo, { status }))
    expect(await (await llamar('gemini', { texto: 'duda', modelo: 'gemini-3.1-flash-lite' }, c)).json()).toEqual({ error: codigo })
  }
})
