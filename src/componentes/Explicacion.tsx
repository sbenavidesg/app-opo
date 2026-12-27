import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { normas, temaPorId } from '../datos/contenido'
import { db } from '../datos/db'
import type { Pregunta, Referencia } from '../dominio/tipos'
import { sobrePregunta } from '../dominio/consulta'
import { Aviso, Boton, deISO, fechaLarga } from './base'
import { Gemini } from './Gemini'

const Cita = ({ r }: { r: Referencia }) => (
  <li className="border-l-4 border-linea pl-4">
    <a href={r.url} target="_blank" rel="noreferrer" className="font-semibold text-petroleo underline underline-offset-4">
      {r.articulo} · {normas[r.norma]?.corto}
    </a>
    <p className="text-sm text-suave">{normas[r.norma]?.titulo}</p>
    {r.extracto && <blockquote className="mt-1.5">«{r.extracto}»</blockquote>}
  </li>
)

function Reportar({ id }: { id: string }) {
  const reporte = useLiveQuery(() => db.reportes.get(id), [id])
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  if (reporte) return (
    <p className="text-sm text-suave">
      Reportada: ya no saldrá en los test. <Boton variante="texto" onClick={() => db.reportes.delete(id)}>Deshacer</Boton>
    </p>
  )
  if (!abierto) return <Boton variante="texto" className="text-sm" onClick={() => setAbierto(true)}>Reportar error</Boton>
  return (
    <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void db.reportes.put({ pregunta: id, motivo: motivo.trim(), fecha: Date.now() }); setAbierto(false) }}>
      <label className="text-sm font-medium" htmlFor={`motivo-${id}`}>¿Qué falla? (opcional)</label>
      <textarea id={`motivo-${id}`} autoFocus rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} className="rounded-lg border border-linea bg-panel px-3 py-2" />
      <div className="flex gap-3">
        <Boton type="submit">Reportar y quitar de los test</Boton>
        <Boton variante="texto" onClick={() => setAbierto(false)}>Cancelar</Boton>
      </div>
    </form>
  )
}

export function Explicacion({ p, orden, elegida }: { p: Pregunta; orden: number[]; elegida: number | undefined }) {
  return (
    <div className="grid gap-4">
      {p.aviso && <Aviso>{p.aviso}</Aviso>}
      <p className="max-w-[72ch]">{p.explicacion}</p>
      {p.referencias.length > 0 && <ul className="grid max-w-[72ch] gap-3">{p.referencias.map((r, i) => <Cita key={i} r={r} />)}</ul>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-suave">
          {p.origen === 'oficial' ? 'Pregunta oficial' : 'Pregunta generada'}.{' '}
          {p.comprobada ? `Cotejada con el texto oficial el ${fechaLarga(deISO(p.comprobada))}.` : 'Respuesta de la plantilla oficial, sin cotejar con un texto oficial.'}
        </p>
        <Reportar id={p.id} />
      </div>
      <div className="border-t border-linea pt-4">
        <Gemini origen={p.id} tema={p.tema} peticiones={['facil', 'otras', 'ejemplo', 'recordar']} redactar={(peticion) => sobrePregunta({ pregunta: p, tema: temaPorId.get(p.tema)!, normas, orden, elegida, peticion })} />
      </div>
    </div>
  )
}
