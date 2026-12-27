import { Link } from 'react-router'
import { claseBoton, deISO, fechaLarga, Titulo } from '../componentes/base'
import { juntar, ListaTareas, nombreDe, rutaDe } from '../componentes/Tareas'
import { bloquePorId, temaPorId, temas } from '../datos/contenido'
import { useDatos, useHoy, usePlan } from '../datos/plan'
import { diasHasta, porcentaje, siguienteTema, temasFlojos } from '../dominio/avance'

export function Hoy() {
  const datos = useDatos()
  const hoy = useHoy()
  const plan = usePlan(datos, hoy)
  if (!datos || !plan) return null
  const { progreso, intentos, ajustes } = datos
  const pendiente = datos.sesiones.find((s) => s.fin === null)
  const tareas = plan.dias[0]?.tareas ?? []
  const hechas = datos.hechas.filter((h) => h.fecha === hoy)
  const primera = tareas[0]
  const siguiente = siguienteTema(temas, progreso, intentos)
  const tema = primera?.tema ? temaPorId.get(primera.tema)! : siguiente.tema
  const motivo = primera ? `Lo primero de hoy, ${primera.minutos} min` : hechas.length ? 'Lo de hoy está hecho. Si te apetece seguir' : siguiente.motivo
  const flojos = temasFlojos(temas, intentos).filter((f) => f.tema.id !== tema.id).slice(0, 3)
  const dias = diasHasta(ajustes.fechaExamen, deISO(hoy))

  return (
    <>
      <Titulo>Hoy</Titulo>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_15rem]">
        <section className="rounded-xl border border-linea bg-panel p-8">
          {pendiente ? (
            <>
              <p className="text-suave">Lo dejaste a medias</p>
              <h2 className="mt-1 text-2xl font-semibold">{pendiente.titulo}</h2>
              <p className="mt-2">Vas por la pregunta {pendiente.indice + 1} de {pendiente.preguntas.length}.</p>
              <Link to={`/sesion/${pendiente.id}`} className={`${claseBoton('principal')} mt-6 text-lg`}>Continuar</Link>
              <p className="mt-6 text-suave">O pasa a <Link to={`/temario/${tema.id}`} className="text-petroleo underline underline-offset-4">{tema.titulo}</Link></p>
            </>
          ) : (
            <>
              <p className="text-suave">{motivo}</p>
              <h2 className="mt-1 max-w-[45ch] text-2xl font-semibold">{primera && !primera.tema ? nombreDe(primera) : tema.titulo}</h2>
              {(!primera || primera.tema) && <p className="mt-2 text-suave">Bloque {tema.bloque}, tema {tema.numero}. {bloquePorId.get(tema.bloque)!.titulo}</p>}
              <Link to={primera ? rutaDe(primera) : `/temario/${tema.id}`} className={`${claseBoton('principal')} mt-6 text-lg`}>Empezar</Link>
            </>
          )}
        </section>
        <aside className="rounded-xl bg-tenue p-6">
          {dias > 0 ? (
            <><p className="text-5xl font-bold tabular-nums">{dias}</p><p>{dias === 1 ? 'día' : 'días'} hasta el examen</p></>
          ) : (
            <p className="text-xl font-semibold">{dias === 0 ? 'El examen es hoy' : 'La fecha del examen ya ha pasado'}</p>
          )}
          <p className="mt-3 text-sm">{fechaLarga(deISO(ajustes.fechaExamen))}</p>
          {!ajustes.fechaOficial && <p className="mt-1 text-sm font-semibold text-aviso">Fecha estimada, no oficial</p>}
          <Link to="/ajustes" className="mt-3 inline-block text-sm text-petroleo underline underline-offset-4">Cambiar fecha</Link>
        </aside>
      </div>
      {tareas.length + hechas.length > 0 && (
        <section className="mt-10">
          <div className="flex items-baseline justify-between gap-6"><h2 className="text-xl font-semibold">Plan de hoy</h2><Link to="/calendario" className="text-petroleo underline underline-offset-4">Ver el calendario</Link></div>
          <div className="mt-2 border-y border-linea"><ListaTareas fecha={hoy} filas={juntar(tareas, hechas)} editable /></div>
        </section>
      )}
      {flojos.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-semibold">Para reforzar</h2>
          <ul className="mt-3 divide-y divide-linea border-y border-linea">
            {flojos.map(({ tema: t, marcador }) => (
              <li key={t.id}>
                <Link to={`/temario/${t.id}`} className="flex justify-between gap-6 py-3 hover:bg-tenue">
                  <span>{t.titulo}</span>
                  <span className="whitespace-nowrap text-suave">{porcentaje(marcador)} % de aciertos</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
