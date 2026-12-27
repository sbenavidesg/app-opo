import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Boton, claseBoton, ESTADOS, Titulo } from '../componentes/base'
import { bloquePorId, normas, preguntas, temaPorId, temas } from '../datos/contenido'
import { Gemini } from '../componentes/Gemini'
import { sobreTema } from '../dominio/consulta'
import { crearSesion, db, guardarEstado } from '../datos/db'
import { porcentaje, porTema } from '../dominio/avance'
import { barajar, disponibles } from '../dominio/seleccion'
import type { Tema } from '../dominio/tipos'

function Notas({ tema, inicial }: { tema: string; inicial: string }) {
  const [texto, setTexto] = useState(inicial)
  const guardado = useRef(inicial)
  const actual = useRef(inicial)
  const guardar = () => {
    if (actual.current === guardado.current) return
    guardado.current = actual.current
    void db.notas.put({ tema, texto: actual.current })
  }
  // Si llega un texto más nuevo de otro dispositivo y aquí no hay nada a medio escribir, se enseña ese.
  useEffect(() => {
    if (actual.current !== guardado.current || inicial === actual.current) return
    guardado.current = actual.current = inicial
    setTexto(inicial)
  }, [inicial])
  useEffect(() => {
    const t = setTimeout(guardar, 600)
    return () => clearTimeout(t)
  }, [texto])
  // Al salir de la pantalla o cerrar la pestaña no se pierde lo último escrito.
  useEffect(() => {
    addEventListener('pagehide', guardar)
    return () => { removeEventListener('pagehide', guardar); guardar() }
  }, [])
  return (
    <textarea
      aria-label="Tus notas" rows={8} maxLength={50_000} value={texto} placeholder="Escribe aquí lo que quieras recordar. Se guarda solo."
      onChange={(e) => { actual.current = e.target.value; setTexto(e.target.value) }}
      className="w-full rounded-lg border border-linea bg-panel px-4 py-3"
    />
  )
}

function Contenido({ tema }: { tema: Tema }) {
  const ir = useNavigate()
  const datos = useLiveQuery(async () => ({
    progreso: await db.progreso.get(tema.id),
    nota: await db.notas.get(tema.id),
    intentos: await db.resultados.where('tema').equals(tema.id).toArray(),
    reportadas: new Set(await db.reportes.toCollection().primaryKeys()),
  }), [tema.id])
  if (!datos) return null
  const estado = datos.progreso?.estado ?? 'sin-empezar'
  const marcador = porTema(datos.intentos).get(tema.id)
  const suyas = disponibles(preguntas.filter((p) => p.tema === tema.id), datos.reportadas)
  const i = temas.indexOf(tema)
  const [antes, despues] = [temas[i - 1], temas[i + 1]]
  const practicar = async () => {
    if (estado === 'sin-empezar') await guardarEstado(tema.id, 'en-curso')
    ir(`/sesion/${await crearSesion({ tipo: 'test', titulo: `Tema ${tema.bloque}.${tema.numero}`, preguntas: barajar(suyas).map((p) => p.id), limiteMin: null, examen: null })}`)
  }
  return (
    <>
      <p className="mb-2 text-suave"><Link to="/temario" className="text-petroleo underline underline-offset-4">Temario</Link> / Bloque {tema.bloque}, tema {tema.numero}. {bloquePorId.get(tema.bloque)!.titulo}</p>
      <Titulo>{tema.titulo}</Titulo>
      <fieldset className="mb-10">
        <legend className="mb-2 font-semibold">¿Cómo lo llevas?</legend>
        <div className="inline-flex overflow-hidden rounded-lg border border-linea bg-panel">
          {ESTADOS.map((e) => (
            <button key={e.id} type="button" aria-pressed={estado === e.id} onClick={() => void guardarEstado(tema.id, e.id)}
              className={`border-l border-linea px-4 py-3 first:border-l-0 ${estado === e.id ? 'bg-petroleo font-semibold text-sobre' : 'hover:bg-tenue'}`}>{e.nombre}</button>
          ))}
        </div>
      </fieldset>
      <div className="grid items-start gap-10 xl:grid-cols-[1fr_20rem]">
        <div className="grid gap-10">
          <section>
            <h2 className="text-xl font-semibold">Qué leer</h2>
            <p className="mt-1 text-suave">Textos oficiales, actualizados por el BOE y la Unión Europea. Se abren en otra pestaña y necesitan conexión.</p>
            <ul className="mt-4 grid gap-4">
              {tema.lecturas.map((l, n) => (
                <li key={n}>
                  <a href={l.url} target="_blank" rel="noreferrer" className="font-semibold text-petroleo underline underline-offset-4">{l.articulo}</a>
                  <p className="text-sm text-suave">{normas[l.norma]!.titulo}</p>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="mb-3 text-xl font-semibold">Tus notas</h2>
            <Notas key={tema.id} tema={tema.id} inicial={datos.nota?.texto ?? ''} />
          </section>
          <Gemini origen={tema.id} tema={tema.id} peticiones={['esquema', 'facil', 'ejemplo']} redactar={(peticion) => sobreTema({ tema, preguntas, normas, peticion })} />
        </div>
        <aside className="row-start-1 rounded-xl bg-tenue p-6 xl:col-start-2">
          <h2 className="text-xl font-semibold">Practicar</h2>
          <p className="mt-2">{suyas.length === 1 ? 'Hay 1 pregunta oficial' : `Hay ${suyas.length} preguntas oficiales`} de este tema.</p>
          {marcador && <p className="mt-2">Llevas {marcador.aciertos} de {marcador.contestadas} bien ({porcentaje(marcador)} %).</p>}
          <Boton variante="principal" className="mt-5 w-full" disabled={!suyas.length} onClick={() => void practicar()}>Practicar este tema</Boton>
        </aside>
      </div>
      <nav aria-label="Otros temas" className="mt-14 flex justify-between gap-6">
        {antes ? <Link to={`/temario/${antes.id}`} className={claseBoton()}>Tema anterior</Link> : <span />}
        {despues && <Link to={`/temario/${despues.id}`} className={claseBoton()}>Tema siguiente</Link>}
      </nav>
    </>
  )
}

export function TemaDetalle() {
  const tema = temaPorId.get(useParams().id ?? '')
  return tema ? <Contenido key={tema.id} tema={tema} /> : <Titulo nota={<Link to="/temario" className="text-petroleo underline">Volver al temario</Link>}>Ese tema no existe</Titulo>
}
