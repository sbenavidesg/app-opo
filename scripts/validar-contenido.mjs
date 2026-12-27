// Valida contenido/: esquema, duplicados y referencias que falten. Sale con error si algo falla.
import { readdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const HOSTS = ['www.boe.es', 'eur-lex.europa.eu']
const normalizar = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim()
const texto = (v) => typeof v === 'string' && v.trim().length > 0

export function validar({ temario, normas, preguntas, examenes }) {
  const errores = []
  const mal = (donde, que) => errores.push(`${donde}: ${que}`)
  const bloques = new Set(temario.bloques.map((b) => b.id))
  const temas = new Set()

  const referencia = (r, donde) => {
    if (!normas[r.norma]) mal(donde, `norma desconocida «${r.norma}»`)
    if (!texto(r.articulo)) mal(donde, 'referencia sin artículo')
    let host = ''
    try { host = new URL(r.url).host } catch { /* se informa abajo */ }
    if (!HOSTS.includes(host)) mal(donde, `enlace no oficial «${r.url}»`)
  }

  for (const t of temario.temas) {
    if (temas.has(t.id)) mal(t.id, 'tema duplicado')
    temas.add(t.id)
    if (!bloques.has(t.bloque)) mal(t.id, 'bloque desconocido')
    if (!texto(t.titulo)) mal(t.id, 'sin título')
    if (!t.lecturas?.length) mal(t.id, 'sin lecturas')
    for (const l of t.lecturas ?? []) referencia(l, t.id)
  }
  if (temas.size !== 58) mal('temario', `hay ${temas.size} temas y el programa tiene 58`)

  const ids = new Set()
  const enunciados = new Map()
  for (const p of preguntas) {
    const d = p.id ?? '(sin id)'
    if (!texto(p.id) || ids.has(p.id)) mal(d, 'id ausente o duplicado')
    ids.add(p.id)
    // Dos preguntas pueden compartir enunciado si las opciones son distintas.
    const clave = normalizar([p.enunciado, ...[...(p.opciones ?? [])].sort()].join('|'))
    if (enunciados.has(clave)) mal(d, `repite ${enunciados.get(clave)}`)
    enunciados.set(clave, d)
    if (!temas.has(p.tema)) mal(d, `tema desconocido «${p.tema}»`)
    if (!texto(p.enunciado) || !texto(p.explicacion)) mal(d, 'falta enunciado o explicación')
    if (p.opciones?.length !== 4 || !p.opciones.every(texto) || new Set(p.opciones.map(normalizar)).size !== 4) mal(d, 'debe tener cuatro opciones distintas')
    if (!['oficial', 'generada'].includes(p.origen)) mal(d, 'origen no válido')
    if (!['vigente', 'anulada', 'desactualizada'].includes(p.estado)) mal(d, 'estado no válido')
    if (p.estado === 'anulada' ? p.respuesta !== null : !['a', 'b', 'c', 'd'].includes(p.respuesta)) mal(d, 'respuesta no válida')
    if (p.estado !== 'vigente' && !texto(p.aviso)) mal(d, 'falta el aviso')
    if (p.comprobada !== null && !/^\d{4}-\d{2}-\d{2}$/.test(p.comprobada)) mal(d, 'fecha de comprobación no válida')
    if ((p.comprobada === null) !== (p.referencias.length === 0)) mal(d, 'solo puede faltar la referencia si no se ha comprobado')
    if (p.origen === 'generada' && p.comprobada === null) mal(d, 'una pregunta generada sin comprobar no puede entrar')
    for (const r of p.referencias) {
      referencia(r, d)
      if (!texto(r.extracto)) mal(d, 'referencia sin texto literal')
    }
  }

  for (const e of examenes) {
    if (e.orden.length !== 100) mal(e.id, `tiene ${e.orden.length} preguntas`)
    const todas = [...e.orden, ...e.reservas]
    if (new Set(todas).size !== todas.length) mal(e.id, 'preguntas repetidas')
    for (const id of [...todas, ...e.anuladas]) if (!ids.has(id)) mal(e.id, `falta la pregunta ${id}`)
    for (const id of e.anuladas) if (preguntas.find((p) => p.id === id)?.estado !== 'anulada') mal(e.id, `${id} debería constar como anulada`)
  }
  return errores
}

export function cargar(raiz = new URL('../contenido/', import.meta.url)) {
  const leer = (f) => JSON.parse(readFileSync(new URL(f, raiz), 'utf8'))
  const carpeta = (c) => readdirSync(new URL(c, raiz)).filter((f) => f.endsWith('.json')).map((f) => leer(c + f))
  return { temario: leer('temario.json'), normas: leer('normas.json'), preguntas: carpeta('preguntas/').flat(), examenes: carpeta('examenes/') }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const c = cargar()
  const errores = validar(c)
  for (const e of errores) console.error('✗ ' + e)
  console.log(`${c.temario.temas.length} temas, ${c.preguntas.length} preguntas, ${c.examenes.length} exámenes: ${errores.length} errores`)
  if (errores.length) process.exit(1)
}
