import { useState } from 'react'
import { Link } from 'react-router'
import { Aviso, claseBoton, duracion, Titulo } from '../componentes/base'
import { Explicacion } from '../componentes/Explicacion'
import { bloques, preguntaPorId } from '../datos/contenido'
import { ordenOpciones } from '../dominio/opciones'
import { acierta, formatearPuntos, indiceCorrecto, puntuar } from '../dominio/puntuacion'
import type { Sesion } from '../dominio/tipos'

const FILTROS = { errores: 'Errores', blancos: 'En blanco', marcadas: 'Marcadas', todas: 'Todas' } as const
type Filtro = keyof typeof FILTROS

export function Resultado({ s }: { s: Sesion }) {
  const ps = s.preguntas.map((id) => preguntaPorId.get(id)!)
  const r = puntuar(ps, s.respuestas)
  const [filtro, setFiltro] = useState<Filtro>(r.errores ? 'errores' : 'todas')
  const agotado = s.limiteMin !== null && s.transcurrido >= s.limiteMin * 60_000
  const grupos: Record<Filtro, typeof ps> = {
    errores: ps.filter((p) => acierta(p, s.respuestas) === false),
    blancos: ps.filter((p) => acierta(p, s.respuestas) === null),
    marcadas: ps.filter((p) => s.marcadas.includes(p.id)),
    todas: ps,
  }
  const porBloques = bloques.map((b) => ({ b, r: puntuar(ps.filter((p) => p.tema.startsWith(`${b.id}-`)), s.respuestas) })).filter((x) => x.r.total)

  return (
    <>
      <Titulo>{s.titulo}: resultado</Titulo>
      {agotado && <div className="mb-6"><Aviso>Se acabó el tiempo y se ha corregido lo que tenías contestado.</Aviso></div>}
      <section className="grid lg:grid-cols-[17rem_1fr] items-start gap-10">
        <div className="rounded-xl bg-tenue p-6">
          <p className="font-semibold">Puntuación directa</p>
          <p className="mt-1 text-5xl font-bold tabular-nums">{formatearPuntos(r.directa)}</p>
          <p>de {r.total} posibles</p>
          <p className="mt-4 text-sm">Son los aciertos menos un tercio de los errores. No es la nota oficial: la mínima la fija el tribunal cada año y no puede bajar del 30 % del máximo.</p>
        </div>
        <table className="w-full text-right tabular-nums [&_td]:pl-5 [&_td]:whitespace-nowrap [&_th]:pl-5 [&_th:first-child]:pl-0 [&_thead_th]:whitespace-nowrap">
          <thead className="text-sm text-suave"><tr className="border-b border-linea"><th className="py-2 text-left font-medium">Bloque</th><th className="font-medium">Aciertos</th><th className="font-medium">Errores</th><th className="font-medium">En blanco</th><th className="font-medium">Directa</th></tr></thead>
          <tbody>
            {porBloques.map(({ b, r: x }) => (
              <tr key={b.id} className="border-b border-linea"><th className="py-2 text-left font-normal">{b.id}. {b.titulo}</th><td>{x.aciertos}</td><td>{x.errores}</td><td>{x.blancos}</td><td className="font-semibold">{formatearPuntos(x.directa)} de {x.total}</td></tr>
            ))}
            <tr className="font-semibold"><th className="py-2 text-left">Total</th><td>{r.aciertos}</td><td>{r.errores}</td><td>{r.blancos}</td><td>{formatearPuntos(r.directa)} de {r.total}</td></tr>
          </tbody>
        </table>
      </section>
      <p className="mt-4 text-suave">Tiempo: {duracion(s.transcurrido)}.</p>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Revisar</h2>
        <div className="mt-3 flex gap-3">
          {(Object.keys(FILTROS) as Filtro[]).map((f) => (
            <button key={f} type="button" aria-pressed={filtro === f} disabled={!grupos[f].length} onClick={() => setFiltro(f)}
              className={`rounded-lg border px-4 py-2 disabled:opacity-45 ${filtro === f ? 'border-petroleo bg-petroleo font-semibold text-sobre' : 'border-linea bg-panel enabled:hover:bg-tenue'}`}>{FILTROS[f]} ({grupos[f].length})</button>
          ))}
        </div>
        <ol className="mt-4 divide-y divide-linea rounded-xl border border-linea bg-panel">
          {grupos[filtro].map((p) => {
            const a = acierta(p, s.respuestas)
            const suya = s.respuestas[p.id]
            return (
              <li key={p.id}>
                <details className="px-6 py-4">
                  <summary>
                    <span className="mr-2 font-semibold">{s.preguntas.indexOf(p.id) + 1}.</span>{p.enunciado}
                    <span className={`ml-3 font-semibold whitespace-nowrap ${a === true ? 'text-bien' : a === false ? 'text-mal' : 'text-suave'}`}>{a === true ? 'Bien' : a === false ? 'Mal' : 'En blanco'}</span>
                  </summary>
                  <div className="mt-4 grid gap-4 pl-6">
                    {a === false && <p><span className="font-semibold text-mal">Tu respuesta: </span>{p.opciones[suya!]}</p>}
                    <p><span className="font-semibold text-bien">Correcta: </span>{p.opciones[indiceCorrecto(p)]}</p>
                    <Explicacion p={p} orden={ordenOpciones(s, p.id)} elegida={suya} />
                  </div>
                </details>
              </li>
            )
          })}
        </ol>
      </section>
      <div className="mt-8 flex gap-3"><Link to="/practicar" className={claseBoton('principal')}>Seguir practicando</Link><Link to="/avance" className={claseBoton()}>Ver mi avance</Link></div>
    </>
  )
}
