import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { db } from '../datos/db'
import { leerClave, leerModelo, preguntarAGemini } from '../datos/gemini'
import { PETICIONES, type Peticion } from '../dominio/consulta'
import { Aviso, Boton } from './base'

/** `origen` es la pregunta o el tema; `redactar` monta el texto completo que se envía. */
export function Gemini({ origen, tema, peticiones, redactar }: { origen: string; tema: string; peticiones: Peticion[]; redactar: (peticion: string) => string }) {
  const anteriores = useLiveQuery(() => db.consultas.where('origen').equals(origen).sortBy('fecha'), [origen])
  const [duda, setDuda] = useState('')
  const [fallo, setFallo] = useState('')
  const [pensando, setPensando] = useState(false)
  if (!leerClave()) return <p className="text-suave">Para preguntar dudas a Gemini, <Link to="/ajustes" className="text-petroleo underline underline-offset-4">añade tu clave en Ajustes</Link>.</p>

  const preguntar = async (visible: string, peticion: string) => {
    setPensando(true)
    setFallo('')
    try {
      const respuesta = await preguntarAGemini(redactar(peticion))
      await db.consultas.add({ id: crypto.randomUUID(), tema, origen, pregunta: visible, respuesta, modelo: leerModelo(), fecha: Date.now() })
      setDuda('')
    } catch (e) {
      setFallo((e as Error).message)
    } finally {
      setPensando(false)
    }
  }
  return (
    <section aria-label="Preguntar a Gemini" className="grid gap-4">
      <h3 className="font-semibold">Preguntar a Gemini</h3>
      {anteriores?.map((c) => (
        <article key={c.id} className="rounded-lg bg-tenue px-5 py-4">
          <div className="flex items-start justify-between gap-4"><h4 className="font-semibold">{c.pregunta}</h4><Boton variante="texto" className="text-sm" onClick={() => void db.consultas.delete(c.id)}>Quitar</Boton></div>
          <p className="mt-2 max-w-[72ch] whitespace-pre-line">{c.respuesta}</p>
        </article>
      ))}
      {!!anteriores?.length && <p className="text-sm text-suave">Respuestas de una IA: pueden tener errores. Si no coinciden con el artículo oficial, vale el artículo.</p>}
      <div className="flex flex-wrap gap-3">
        {peticiones.map((k) => <Boton key={k} disabled={pensando} onClick={() => void preguntar(PETICIONES[k].boton, PETICIONES[k].texto)}>{PETICIONES[k].boton}</Boton>)}
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (duda.trim()) void preguntar(duda.trim(), duda.trim()) }}>
        <label className="grid min-w-64 flex-1 gap-1 text-sm">Otra duda
          <input value={duda} maxLength={600} disabled={pensando} onChange={(e) => setDuda(e.target.value)} className="rounded-lg border border-linea bg-panel px-3 py-2.5 text-base" />
        </label>
        <Boton type="submit" disabled={pensando || !duda.trim()}>Preguntar</Boton>
      </form>
      <div role="status">{pensando && <p className="text-suave">Gemini está escribiendo…</p>}{fallo && <Aviso>{fallo}</Aviso>}</div>
    </section>
  )
}
