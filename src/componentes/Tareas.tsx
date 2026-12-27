import { Link } from 'react-router'
import { temaPorId } from '../datos/contenido'
import { completar, deshacer } from '../datos/plan'
import type { Hecha, Tarea } from '../dominio/tipos'

const VERBO = { estudio: 'Estudiar', refuerzo: 'Reforzar', repaso: 'Repasar', test: 'Test de lo estudiado y falladas', simulacro: 'Simulacro de 100 preguntas' } as const
export const rutaDe = (t: Tarea) => (t.tema ? `/temario/${t.tema}` : '/practicar')
export const corta = (t: Tarea) => { const x = t.tema && temaPorId.get(t.tema); return x ? `${x.bloque}.${x.numero}` : t.tipo === 'test' ? 'Test' : 'Simulacro' }
export const nombreDe = (t: Tarea) => { const x = t.tema && temaPorId.get(t.tema); return x ? `${VERBO[t.tipo]} ${x.bloque}.${x.numero}` : VERBO[t.tipo] }

interface Fila { tarea: Tarea; hecha?: Hecha | undefined }
export const juntar = (pendientes: Tarea[], hechas: Hecha[]): Fila[] => [...hechas.map((h) => ({ tarea: h.tarea, hecha: h })), ...pendientes.map((tarea) => ({ tarea }))]

/** Con `editable`, cada tarea se puede marcar y desmarcar. */
export const ListaTareas = ({ fecha, filas, editable, nota }: { fecha: string; filas: Fila[]; editable: boolean; nota?: string }) => (
  <ul className="divide-y divide-linea">
    {filas.map(({ tarea: t, hecha }) => (
      <li key={hecha?.id ?? t.id} className="flex items-start gap-3 py-3">
        {editable && (
          <label className="-m-2 grid shrink-0 cursor-pointer place-items-center p-2">
            <input type="checkbox" className="size-6 accent-petroleo" checked={!!hecha} aria-label={`${nombreDe(t)}: hecho`} onChange={() => void (hecha ? deshacer(hecha) : completar(fecha, t))} />
          </label>
        )}
        <div className={`min-w-0 flex-1 ${hecha ? 'text-suave' : ''}`}>
          <p className="font-semibold">{editable ? <Link to={rutaDe(t)} className="underline-offset-4 hover:underline">{nombreDe(t)}</Link> : nombreDe(t)}</p>
          {t.tema && <p className="line-clamp-2 text-sm text-suave">{temaPorId.get(t.tema)?.titulo}</p>}
        </div>
        <span className="shrink-0 text-sm text-suave tabular-nums">{hecha ? 'Hecho' : (nota ?? `${t.minutos} min`)}</span>
      </li>
    ))}
  </ul>
)
