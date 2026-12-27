import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Boton, Titulo } from '../componentes/base'
import { preguntaPorId } from '../datos/contenido'
import { AJUSTES_INICIALES, db } from '../datos/db'

const TEMAS = [['sistema', 'Como el ordenador'], ['claro', 'Claro'], ['oscuro', 'Oscuro']] as const

export function Ajustes() {
  const ajustes = useLiveQuery(async () => (await db.ajustes.get('unico')) ?? AJUSTES_INICIALES)
  const reportes = useLiveQuery(() => db.reportes.toArray())
  const [apariencia, setApariencia] = useState(localStorage.getItem('tema') ?? 'sistema')
  if (!ajustes || !reportes) return null
  const aplicar = (v: string) => {
    if (v === 'sistema') localStorage.removeItem('tema')
    else localStorage.setItem('tema', v)
    document.documentElement.classList.toggle('dark', v === 'oscuro' || (v === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches))
    setApariencia(v)
  }
  return (
    <>
      <Titulo>Ajustes</Titulo>
      <div className="grid max-w-3xl gap-10">
        <section>
          <h2 className="text-xl font-semibold">Fecha del examen</h2>
          <div className="mt-3 flex items-center gap-6">
            <input type="date" aria-label="Fecha del examen" value={ajustes.fechaExamen} className="rounded-lg border border-linea bg-panel px-3 py-2.5"
              onChange={(e) => { if (e.target.value) void db.ajustes.put({ ...ajustes, fechaExamen: e.target.value }) }} />
            <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-petroleo" checked={ajustes.fechaOficial} onChange={(e) => void db.ajustes.put({ ...ajustes, fechaOficial: e.target.checked })} />Es la fecha oficial</label>
          </div>
          {!ajustes.fechaOficial && <p className="mt-2 text-aviso">Es una estimación. Márcala como oficial cuando se publique en el BOE.</p>}
        </section>
        <fieldset>
          <legend className="text-xl font-semibold">Apariencia</legend>
          <div className="mt-3 flex gap-6">{TEMAS.map(([v, n]) => <label key={v} className="flex items-center gap-2"><input type="radio" name="apariencia" className="size-5 accent-petroleo" checked={apariencia === v} onChange={() => aplicar(v)} />{n}</label>)}</div>
        </fieldset>
        <section>
          <h2 className="text-xl font-semibold">Preguntas reportadas</h2>
          {reportes.length ? (
            <ul className="mt-2 divide-y divide-linea">
              {reportes.map((r) => <li key={r.pregunta} className="flex items-start justify-between gap-6 py-3"><span>{preguntaPorId.get(r.pregunta)?.enunciado ?? r.pregunta}{r.motivo && <span className="block text-suave">{r.motivo}</span>}</span><Boton className="shrink-0" onClick={() => void db.reportes.delete(r.pregunta)}>Volver a usarla</Boton></li>)}
            </ul>
          ) : <p className="mt-2 text-suave">Ninguna. Puedes reportar una desde su explicación.</p>}
        </section>
        <section>
          <h2 className="text-xl font-semibold">Tus datos</h2>
          <p className="mt-2 max-w-[68ch] text-suave">Tu progreso se guarda solo en este navegador. Si borras sus datos, se pierde. La copia de seguridad llegará en la siguiente fase.</p>
        </section>
      </div>
    </>
  )
}
