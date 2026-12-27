import Dexie from 'dexie'
import type { Nota } from '../dominio/tipos'
import { cuenta, ErrorApi, leerCuenta, pedir } from './cuenta'
import { aplicar, db, TABLAS, todosLosRegistros } from './db'

interface Cambio { tabla: string; clave: string; datos: string | null }
interface Respuesta { version: number; cambios: Cambio[]; mas: boolean }
export type Enviar = (cuerpo: { desde: number; cambios: Cambio[] }) => Promise<Respuesta>

const LOTE = 200
const TAMANO = 1_000_000
const nombre = (c: { tabla: string; clave: string }) => `${c.tabla}/${c.clave}`

/** Lo que ha cambiado aquí desde la última copia común, comparando con ella registro a registro. */
export async function pendientes(): Promise<Cambio[]> {
  const [registros, base] = await db.transaction('r', [...Object.keys(TABLAS), 'base'], () => Promise.all([todosLosRegistros(), db.base.toArray()]))
  const antes = new Map(base.map((b) => [nombre(b), b.datos]))
  const cambios: Cambio[] = []
  for (const r of registros) {
    const datos = JSON.stringify(r.datos)
    if (antes.get(nombre(r)) !== datos) cambios.push({ tabla: r.tabla, clave: r.clave, datos })
    antes.delete(nombre(r))
  }
  for (const b of base) if (antes.has(nombre(b))) cambios.push({ tabla: b.tabla, clave: b.clave, datos: null })
  return cambios
}

const anotar = (c: Cambio) => (c.datos === null ? db.base.delete([c.tabla, c.clave]) : db.base.put({ tabla: c.tabla, clave: c.clave, datos: c.datos }))

/** Dos versiones distintas de unas notas se conservan juntas, para no perder ninguna. */
export function unirNotas(aqui: string, alli: string) {
  const [a, b] = [aqui, alli].map((x) => (JSON.parse(x) as Nota).texto) as [string, string]
  return a.includes(b) ? a : b.includes(a) ? b : `${b}\n\n${a}`
}

/** Baja lo de otros dispositivos y sube lo pendiente. Si algo cambió en los dos sitios, queda lo de aquí. */
export async function sincronizar(enviar: Enviar) {
  let cola: Cambio[] = []
  let bajando = true
  do {
    const lote: Cambio[] = []
    for (let n = 0; cola.length && lote.length < LOTE; ) {
      n += cola[0]!.datos?.length ?? 0
      if (lote.length && n > TAMANO) break
      lote.push(cola.shift()!)
    }
    const desde = (await db.meta.get('version'))?.valor ?? 0
    const r = await enviar({ desde, cambios: lote })
    await db.transaction('rw', [...Object.keys(TABLAS), 'base', 'meta'], async () => {
      for (const c of lote) await anotar(c)
      for (const c of r.cambios) {
        if (!(c.tabla in TABLAS)) continue
        const local = (await db.table(c.tabla).get(c.clave)) as unknown
        const aqui = local === undefined ? null : JSON.stringify(local)
        const comun = (await db.base.get([c.tabla, c.clave]))?.datos ?? null
        const poner = (datos: string | null) => aplicar([{ tabla: c.tabla, clave: c.clave, datos: datos === null ? null : JSON.parse(datos) }])
        if (aqui === comun && aqui !== c.datos) await poner(c.datos)
        else if (c.tabla === 'notas' && aqui && c.datos && c.datos !== comun && aqui !== c.datos) await poner(JSON.stringify({ tema: c.clave, texto: unirNotas(aqui, c.datos) }))
        await anotar(c)
      }
      await db.meta.put({ id: 'version', valor: r.version })
    })
    if (r.mas) { bajando = true; continue }
    if (bajando) cola = await pendientes()
    bajando = false
  } while (bajando || cola.length)
}

export type Estado = { tipo: 'local' | 'guardando' | 'pendiente' | 'fallo' | 'sin-acceso' } | { tipo: 'guardado'; hora: number }
let estado: Estado = { tipo: cuenta ? 'guardando' : 'local' }
const oyentes = new Set<() => void>()
export const leerEstado = () => estado
export const escuchar = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }
const poner = (e: Estado) => { estado = e; oyentes.forEach((f) => f()) }

let enCurso: Promise<boolean> | null = null
/** Devuelve si todo quedó en el servidor. */
export function sincronizarYa(): Promise<boolean> {
  if (!cuenta) return Promise.resolve(false)
  return (enCurso ??= (async () => {
    try {
      await sincronizar((c) => pedir('sincronizar', { ...c, usuario: cuenta!.usuario }))
      poner({ tipo: 'guardado', hora: Date.now() })
      return true
    } catch (e) {
      if (!(e instanceof ErrorApi) && !(e instanceof TypeError)) console.error(e)
      const estado = e instanceof ErrorApi ? e.estado : 0
      // 409: en otra pestaña se ha entrado con otra cuenta.
      if (estado === 409 && leerCuenta()?.usuario !== cuenta!.usuario) location.reload()
      poner({ tipo: estado === 401 || estado === 409 ? 'sin-acceso' : e instanceof TypeError ? 'pendiente' : 'fallo' })
      return false
    } finally {
      enCurso = null
    }
  })())
}

/** Guarda poco después de cada cambio, y repasa al volver a la app, al recuperar la conexión y cada minuto. */
export function mantenerSincronizado() {
  if (!cuenta) return () => {}
  let aviso: ReturnType<typeof setTimeout> | undefined
  const pronto = () => { aviso ??= setTimeout(() => { aviso = undefined; void sincronizarYa() }, 4000) }
  const alCambiar = (partes: Record<string, unknown>) => {
    if (Object.keys(partes).some((p) => p.startsWith(`idb://${db.name}/`) && !/\/(base|meta)\//.test(p))) pronto()
  }
  const alVolver = () => { if (!document.hidden) void sincronizarYa() }
  const alCambiarCuenta = (e: StorageEvent) => { if (e.key === 'cuenta') location.reload() }
  addEventListener('storage', alCambiarCuenta)
  Dexie.on('storagemutated', alCambiar)
  addEventListener('online', alVolver)
  document.addEventListener('visibilitychange', alVolver)
  const cada = setInterval(alVolver, 60_000)
  alVolver()
  return () => {
    clearTimeout(aviso)
    clearInterval(cada)
    Dexie.on('storagemutated').unsubscribe(alCambiar)
    removeEventListener('storage', alCambiarCuenta)
    removeEventListener('online', alVolver)
    document.removeEventListener('visibilitychange', alVolver)
  }
}
