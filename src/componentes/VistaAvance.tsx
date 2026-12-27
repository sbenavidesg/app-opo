import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Barra, duracion, fechaLarga } from './base'
import { bloques, preguntaPorId, temas, temasDe } from '../datos/contenido'
import type { DatosAlumna } from '../datos/plan'
import { MINIMO_PARA_VALORAR, porBloque, porcentaje, temasFlojos } from '../dominio/avance'
import { formatearPuntos, puntuar } from '../dominio/puntuacion'

const Enlace = ({ a, activo, className, children }: { a: string; activo: boolean; className: string; children: ReactNode }) =>
  activo ? <Link to={a} className={className}>{children}</Link> : <span className={className.replace(/hover:\S+|text-petroleo|underline\S*/g, '')}>{children}</span>

/** `enlazar`: los temas y los test solo se pueden abrir desde la propia cuenta. */
export function VistaAvance({ datos, enlazar }: { datos: DatosAlumna; enlazar: boolean }) {
  const { intentos, sesiones } = datos
  const estado = new Map(datos.progreso.map((p) => [p.tema, p.estado]))
  const listos = temas.filter((t) => ['repasado', 'dominado'].includes(estado.get(t.id) ?? '')).length
  const contestadas = intentos.filter((i) => i.acierto !== null)
  const total = porcentaje({ contestadas: contestadas.length, aciertos: contestadas.filter((i) => i.acierto).length })
  const marcadores = porBloque(intentos)
  const flojos = temasFlojos(temas, intentos)
  const cifras = [
    [`${listos} de ${temas.length}`, 'temas repasados o dominados'],
    [String(contestadas.length), 'preguntas contestadas'],
    [total === null ? 'Sin datos' : `${total} %`, 'de aciertos'],
    [duracion(sesiones.reduce((n, s) => n + s.transcurrido, 0)), 'practicando'],
  ]
  return (
    <>
      <dl className="flex flex-wrap gap-x-12 gap-y-6 border-b border-linea pb-8">
        {cifras.map(([n, q]) => <div key={q} className="flex flex-col-reverse justify-end"><dt className="text-suave">{q}</dt><dd className="text-2xl font-bold tabular-nums">{n}</dd></div>)}
      </dl>
      <section className="mt-8">
        <h2 className="text-xl font-semibold">Por bloque</h2>
        <table className="mt-3 w-full">
          <thead className="text-left text-sm text-suave"><tr className="border-b border-linea"><th className="py-2 font-medium">Bloque</th><th className="w-44 font-medium xl:w-60">Temas repasados</th><th className="w-48 pl-8 font-medium xl:w-60">Aciertos en preguntas</th></tr></thead>
          <tbody>
            {bloques.map((b) => {
              const ts = temasDe(b.id)
              const n = ts.filter((t) => ['repasado', 'dominado'].includes(estado.get(t.id) ?? '')).length
              const m = marcadores.get(b.id)
              const pc = m ? porcentaje(m)! : null
              return (
                <tr key={b.id} className="border-b border-linea">
                  <th className="py-3 pr-6 text-left font-normal">{b.id}. {b.titulo}</th>
                  <td><p className="mb-1 text-sm">{n} de {ts.length}</p><Barra valor={(n / ts.length) * 100} etiqueta={`${n} de ${ts.length} temas repasados`} /></td>
                  <td className="pl-8">{pc === null ? <span className="text-sm text-suave">Aún sin preguntas</span> : <><p className="mb-1 text-sm">{pc} % de {m!.contestadas}</p><Barra valor={pc} etiqueta={`${pc} % de aciertos`} /></>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
      <section className="mt-10">
        <h2 className="text-xl font-semibold">Temas que más se resisten</h2>
        {flojos.length ? (
          <ol className="mt-3 divide-y divide-linea border-y border-linea">
            {flojos.slice(0, 8).map(({ tema: t, marcador: m }) => (
              <li key={t.id}><Enlace a={`/temario/${t.id}`} activo={enlazar} className="flex justify-between gap-6 py-3 hover:bg-tenue"><span><span className="mr-2 text-suave">{t.bloque}.{t.numero}</span>{t.titulo}</span><span className="whitespace-nowrap">{m.aciertos} de {m.contestadas} bien</span></Enlace></li>
            ))}
          </ol>
        ) : <p className="mt-2 text-suave">Aquí saldrán los temas con menos del 70 % de aciertos, a partir de {MINIMO_PARA_VALORAR} preguntas contestadas en cada uno.</p>}
      </section>
      <section className="mt-10">
        <h2 className="text-xl font-semibold">Test, simulacros y exámenes</h2>
        {sesiones.some((s) => s.fin) ? (
          <table className="mt-3 w-full">
            <thead className="text-left text-sm text-suave"><tr className="border-b border-linea"><th className="py-2 font-medium">Fecha</th><th className="font-medium">Práctica</th><th className="font-medium">Puntuación directa</th><th className="font-medium">Tiempo</th></tr></thead>
            <tbody>
              {sesiones.filter((s) => s.fin).map((s) => {
                const r = puntuar(s.preguntas.flatMap((id) => preguntaPorId.get(id) ?? []), s.respuestas)
                return <tr key={s.id} className="border-b border-linea"><td className="py-2.5">{fechaLarga(s.fin!)}</td><td><Enlace a={`/sesion/${s.id}`} activo={enlazar} className="text-petroleo underline underline-offset-4">{s.titulo}</Enlace></td><td className="tabular-nums">{formatearPuntos(r.directa)} de {r.total}</td><td>{duracion(s.transcurrido)}</td></tr>
              })}
            </tbody>
          </table>
        ) : <p className="mt-2 text-suave">Aparecerán aquí al terminarlos.</p>}
      </section>
    </>
  )
}
