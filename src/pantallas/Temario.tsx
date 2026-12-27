import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { MarcaEstado, Titulo } from '../componentes/base'
import { bloques, temasDe } from '../datos/contenido'
import { db } from '../datos/db'

export function Temario() {
  const progreso = useLiveQuery(() => db.progreso.toArray())
  const estado = new Map(progreso?.map((p) => [p.tema, p.estado]))
  return (
    <>
      <Titulo nota="Los 58 temas del programa oficial, con su título literal.">Temario</Titulo>
      <nav aria-label="Bloques" className="mb-8 flex flex-wrap gap-x-5 gap-y-1">
        {bloques.map((b) => (
          <button key={b.id} type="button" className="text-petroleo underline underline-offset-4" onClick={() => document.getElementById(`bloque-${b.id}`)?.scrollIntoView({ block: 'start' })}>Bloque {b.id}</button>
        ))}
      </nav>
      <div className="grid gap-10">
        {bloques.map((b) => {
          const ts = temasDe(b.id)
          const hechos = ts.filter((t) => ['repasado', 'dominado'].includes(estado.get(t.id) ?? '')).length
          return (
            <section key={b.id} id={`bloque-${b.id}`} className="scroll-mt-6">
              <div className="flex items-baseline justify-between gap-6">
                <h2 className="text-xl font-semibold">{b.id}. {b.titulo}</h2>
                <p className="whitespace-nowrap text-suave">{hechos} de {ts.length} repasados</p>
              </div>
              <ol className="mt-3 divide-y divide-linea rounded-xl border border-linea bg-panel">
                {ts.map((t) => (
                  <li key={t.id}>
                    <Link to={`/temario/${t.id}`} className="grid grid-cols-[2rem_1fr_9rem] gap-3 px-5 py-3 hover:bg-tenue">
                      <span className="text-suave tabular-nums">{t.numero}</span>
                      <span>{t.titulo}</span>
                      <MarcaEstado estado={estado.get(t.id) ?? 'sin-empezar'} />
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )
        })}
      </div>
    </>
  )
}
