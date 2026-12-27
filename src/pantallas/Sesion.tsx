import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useParams } from 'react-router'
import { Aviso, Boton, claseBoton, Titulo } from '../componentes/base'
import { Explicacion } from '../componentes/Explicacion'
import { preguntaPorId } from '../datos/contenido'
import { db, terminarSesion } from '../datos/db'
import { ordenOpciones } from '../dominio/opciones'
import { indiceCorrecto } from '../dominio/puntuacion'
import type { Sesion as TSesion } from '../dominio/tipos'
import { Resultado } from './Resultado'

/** Si el ordenador se suspende, ese rato no cuenta como tiempo de estudio. */
const SALTO_MAXIMO = 90_000

function reloj(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function EnMarcha({ inicial, alTerminar }: { inicial: TSesion; alTerminar: () => void }) {
  const [s, setS] = useState(inicial)
  const [elegida, setElegida] = useState<number | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const viva = useRef(s)
  viva.current = s
  const cerrada = useRef(false)
  const escrita = useRef(JSON.stringify(inicial))

  const guardar = useCallback(() => { 
    if (cerrada.current) return
    void db.transaction('rw', db.sesiones, async () => {
      const guardada = await db.sesiones.get(viva.current.id)
      // Si se terminó o se borró desde otro dispositivo, aquí ya no se toca.
      if (guardada?.fin !== null) { cerrada.current = true; alTerminar(); return }
      if (JSON.stringify(guardada) !== escrita.current) {
        // Se ha avanzado en otro dispositivo: se juntan las respuestas de los dos.
        const v = viva.current
        viva.current = { ...guardada, respuestas: { ...guardada.respuestas, ...v.respuestas }, marcadas: [...new Set([...guardada.marcadas, ...v.marcadas])], transcurrido: Math.max(guardada.transcurrido, v.transcurrido) }
        if (viva.current.indice !== v.indice) setElegida(null)
        setS(viva.current)
      }
      escrita.current = JSON.stringify(viva.current)
      await db.sesiones.put(viva.current)
    })
  }, [alTerminar])
  const cambiar = (c: Partial<TSesion>) => {
    viva.current = { ...viva.current, ...c }
    setS(viva.current)
    guardar()
  }
  const terminar = useCallback(async () => {
    if (cerrada.current) return
    cerrada.current = true
    await terminarSesion(viva.current)
    alTerminar()
  }, [alTerminar])

  useEffect(() => {
    let antes = Date.now()
    let n = 0
    const t = setInterval(() => {
      const ahora = Date.now()
      // Un test olvidado en otra pestaña no suma tiempo. En un simulacro el reloj no para.
      if (document.hidden && !viva.current.limiteMin) { antes = ahora; return }
      const transcurrido = viva.current.transcurrido + Math.min(ahora - antes, SALTO_MAXIMO)
      antes = ahora
      viva.current = { ...viva.current, transcurrido }
      setS(viva.current)
      if (++n % 5 === 0) guardar()
      if (viva.current.limiteMin && transcurrido >= viva.current.limiteMin * 60_000) void terminar()
    }, 1000)
    addEventListener('pagehide', guardar)
    return () => { clearInterval(t); removeEventListener('pagehide', guardar); guardar() }
  }, [guardar, terminar])

  const id = s.preguntas[s.indice]!
  const p = preguntaPorId.get(id)!
  const orden = ordenOpciones(s, id)
  const esTest = s.tipo === 'test'
  const respondida = s.respuestas[id]
  const corregida = esTest && respondida !== undefined
  const marcada = s.marcadas.includes(id)
  const ultima = s.indice === s.preguntas.length - 1
  const contestadas = Object.keys(s.respuestas).length

  const ira = (i: number) => {
    if (i < 0 || i >= s.preguntas.length) return
    setElegida(null)
    setConfirmar(false)
    cambiar({ indice: i })
    scrollTo(0, 0)
  }
  const elegir = (posicion: number) => {
    const original = orden[posicion]
    if (original === undefined || corregida) return
    if (esTest) return setElegida(original)
    // En examen, pulsar otra vez la misma opción la deja en blanco.
    const { [id]: previa, ...resto } = s.respuestas
    cambiar({ respuestas: previa === original ? resto : { ...resto, [id]: original } })
  }
  const comprobar = () => { if (elegida !== null) { cambiar({ respuestas: { ...s.respuestas, [id]: elegida } }); setElegida(null) } }
  const marcar = () => cambiar({ marcadas: marcada ? s.marcadas.filter((x) => x !== id) : [...s.marcadas, id] })
  const seguir = () => (ultima ? (esTest ? void terminar() : setConfirmar(true)) : ira(s.indice + 1))

  const teclas = useRef<(e: KeyboardEvent) => void>(() => {})
  teclas.current = (e) => {
    const destino = e.target as HTMLElement
    if (e.ctrlKey || e.metaKey || e.altKey || destino.closest('input, textarea, select')) return
    const k = e.key.toLowerCase()
    const posicion = 'abcd'.includes(k) ? 'abcd'.indexOf(k) : '1234'.includes(k) ? '1234'.indexOf(k) : -1
    if (posicion >= 0) elegir(posicion)
    else if (k === 'm') marcar()
    else if (k === 'arrowright') ira(s.indice + 1)
    else if (k === 'arrowleft') ira(s.indice - 1)
    else if (k === 'enter' && !(destino.closest('button, a, summary') && !destino.closest('[data-opcion]'))) {
      e.preventDefault()
      if (esTest && !corregida && elegida !== null) comprobar()
      else seguir()
    }
  }
  useLayoutEffect(() => {
    // Pinta ya, para que dos teclas muy seguidas no trabajen con datos viejos.
    const f = (e: KeyboardEvent) => flushSync(() => teclas.current(e))
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])

  const correcta = indiceCorrecto(p)
  const actual = corregida || !esTest ? respondida : (elegida ?? undefined)
  const restante = s.limiteMin ? s.limiteMin * 60_000 - s.transcurrido : null

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-6 flex items-center justify-between gap-6 border-b border-linea pb-4">
        <div>
          <h1 className="font-semibold">{s.titulo}</h1>
          <p className="text-suave">Pregunta {s.indice + 1} de {s.preguntas.length}{!esTest && `. Contestadas: ${contestadas}`}</p>
        </div>
        <div className="flex items-center gap-5">
          {restante !== null && <p className={`text-2xl font-semibold tabular-nums ${restante < 600_000 ? 'text-aviso' : ''}`} aria-label="Tiempo restante">{reloj(restante)}</p>}
          <Link to="/practicar" className={claseBoton('texto')}>Dejarlo para luego</Link>
          <Boton onClick={() => (esTest && contestadas === s.preguntas.length ? void terminar() : setConfirmar(true))}>Terminar</Boton>
        </div>
      </header>

      {confirmar && (
        <div role="alertdialog" aria-label="Terminar" className="mb-6 flex items-center justify-between gap-6 rounded-lg bg-aviso-fondo px-5 py-4">
          <p>{contestadas < s.preguntas.length ? `Te quedan ${s.preguntas.length - contestadas} sin contestar. En blanco no restan.` : 'Has contestado todas.'} ¿Terminar y corregir?</p>
          <div className="flex shrink-0 gap-3">
            <Boton onClick={() => setConfirmar(false)}>Seguir</Boton>
            <Boton variante="principal" autoFocus onClick={() => void terminar()}>Terminar y corregir</Boton>
          </div>
        </div>
      )}

      <h2 className="max-w-[68ch] text-xl leading-snug font-semibold text-pretty">{p.enunciado}</h2>
      <div className="mt-6 grid gap-3">
        {orden.map((o, i) => {
          const buena = corregida && o === correcta
          const fallo = corregida && o === respondida && !buena
          const color = buena ? 'border-bien bg-bien-fondo' : fallo ? 'border-mal bg-mal-fondo' : actual === o ? 'border-petroleo bg-tenue' : 'border-linea bg-panel enabled:hover:bg-tenue'
          return (
            <button key={o} type="button" data-opcion disabled={corregida} aria-pressed={actual === o} onClick={() => elegir(i)}
              className={`grid grid-cols-[2rem_1fr_auto] gap-3 rounded-lg border-2 px-5 py-4 text-left ${color}`}>
              <span className="font-bold">{'ABCD'[i]}</span>
              <span>{p.opciones[o]}</span>
              {(buena || fallo) && <span className={`font-semibold ${buena ? 'text-bien' : 'text-mal'}`}>{buena ? 'Correcta' : 'Tu respuesta'}</span>}
            </button>
          )
        })}
      </div>

      {corregida && <div className="mt-6 rounded-xl border border-linea bg-panel p-6"><Explicacion key={id} p={p} orden={orden} elegida={respondida} /></div>}

      <footer className="mt-8 flex items-center justify-between gap-4">
        <div className="flex gap-3">
          <Boton disabled={s.indice === 0} onClick={() => ira(s.indice - 1)}>Anterior</Boton>
          <Boton aria-pressed={marcada} onClick={marcar} className={marcada ? 'border-aviso text-aviso' : ''}>{marcada ? 'Marcada para revisar' : 'Marcar para revisar'}</Boton>
        </div>
        {esTest && !corregida && elegida !== null
          ? <Boton variante="principal" onClick={comprobar}>Comprobar</Boton>
          : <Boton variante={corregida || !esTest ? 'principal' : 'secundario'} onClick={seguir}>{ultima ? 'Terminar' : actual === undefined ? 'Dejar en blanco' : 'Siguiente'}</Boton>}
      </footer>
      <p className="mt-4 text-sm text-suave pointer-coarse:hidden">Teclado: A a D para elegir, Intro para {esTest ? 'comprobar y seguir' : 'seguir'}, flechas para moverte y M para marcar.</p>

      {!esTest && (
        <nav aria-label="Ir a una pregunta" className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(2.6rem,1fr))] gap-1.5">
          {s.preguntas.map((x, i) => {
            const hecha = s.respuestas[x] !== undefined
            const m = s.marcadas.includes(x)
            return (
              <button key={x} type="button" onClick={() => ira(i)} aria-current={i === s.indice ? 'step' : undefined}
                aria-label={`Pregunta ${i + 1}, ${hecha ? 'contestada' : 'en blanco'}${m ? ', marcada' : ''}`}
                className={`rounded border py-2 text-sm tabular-nums ${hecha ? 'border-petroleo bg-petroleo text-sobre' : 'border-linea bg-panel'} ${m ? 'ring-3 ring-[#ffc861]' : ''} ${i === s.indice ? 'font-bold underline' : ''}`}>{i + 1}</button>
            )
          })}
        </nav>
      )}
    </div>
  )
}

export function Sesion() {
  const { id = '' } = useParams()
  const [s, setS] = useState<TSesion | null | undefined>(undefined)
  const cargar = useCallback(() => { void db.sesiones.get(id).then((x) => setS(x ?? null)) }, [id])
  useEffect(cargar, [cargar])
  if (s === undefined) return null
  if (s === null) return <Titulo nota={<Link to="/practicar" className="text-petroleo underline">Volver a Practicar</Link>}>Esa sesión ya no existe</Titulo>
  if (s.preguntas.some((x) => !preguntaPorId.has(x))) return <Aviso>Esta sesión usa preguntas que ya no están en la app.</Aviso>
  return s.fin === null ? <EnMarcha key={s.id} inicial={s} alTerminar={cargar} /> : <Resultado s={s} />
}
