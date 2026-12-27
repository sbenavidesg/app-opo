import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Aviso, Boton, Titulo } from '../componentes/base'
import { Reiniciar } from '../componentes/Reiniciar'
import { preguntaPorId } from '../datos/contenido'
import { cuenta, pedir } from '../datos/cuenta'
import { aplicar, db, guardarAjustes, leerAjustes, reiniciarBloque, TABLAS, todosLosRegistros } from '../datos/db'
import { guardarClave, guardarModelo, leerClave, leerModelo, preguntarAGemini } from '../datos/gemini'
import { pendientes, sincronizarYa } from '../datos/sincronizar'
import { MODELOS } from '../dominio/consulta'
import type { Registro } from '../dominio/reinicio'
import { aFecha } from '../dominio/plan'

const TEMAS = [['sistema', 'Como el dispositivo'], ['claro', 'Claro'], ['oscuro', 'Oscuro']] as const

function ClaveGemini() {
  const [clave, setClave] = useState(leerClave)
  const [guardada, setGuardada] = useState(clave)
  const [modelo, setModelo] = useState(leerModelo)
  const [prueba, setPrueba] = useState<{ bien: boolean; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const probar = async (c: string, m: string) => {
    setOcupado(true)
    setPrueba(null)
    try {
      await preguntarAGemini('Contesta solo con la palabra «listo».', c, m)
      setPrueba({ bien: true, texto: 'La clave funciona.' })
    } catch (e) {
      setPrueba({ bien: false, texto: (e as Error).message })
    }
    setOcupado(false)
  }
  const guardar = (c: string) => {
    guardarClave(c)
    setClave(c.trim())
    setGuardada(c.trim())
    setPrueba(null)
    if (c.trim()) void probar(c.trim(), modelo)
  }
  return (
    <section>
      <h2 className="text-xl font-semibold">Gemini</h2>
      <p className="mt-2 max-w-[68ch] text-suave">Para preguntar dudas sobre una pregunta o un tema. La clave gratuita se crea en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-petroleo underline underline-offset-4">Google AI Studio</a>. Se guarda solo en este dispositivo, así que hay que ponerla en cada uno.</p>
      <p className="mt-2 max-w-[68ch] text-suave">En el nivel gratuito, Google puede usar lo que escribas y puede leerlo una persona. No pongas datos personales.</p>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); guardar(clave) }}>
        <label className="grid min-w-64 flex-1 gap-1 text-sm">Clave<input type="password" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value)} className="rounded-lg border border-linea bg-panel px-3 py-2.5 text-base" /></label>
        <label className="grid gap-1 text-sm">Modelo
          <select value={modelo} onChange={(e) => { setModelo(e.target.value); guardarModelo(e.target.value) }} className="rounded-lg border border-linea bg-panel px-3 py-2.5 text-base">{MODELOS.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
        </label>
        <Boton type="submit" disabled={ocupado || !clave.trim()}>Guardar y probar</Boton>
        {guardada && <Boton variante="texto" onClick={() => guardar('')}>Quitar la clave</Boton>}
      </form>
      <div role="status" className="mt-3">{ocupado && <p className="text-suave">Probando…</p>}{prueba && (prueba.bien ? <p className="text-bien">{prueba.texto}</p> : <Aviso>{prueba.texto}</Aviso>)}</div>
    </section>
  )
}

const esRegistro = (r: Partial<Registro> | null) => !!r && typeof r.tabla === 'string' && r.tabla in TABLAS && typeof r.clave === 'string' && !!r.datos && typeof r.datos === 'object' &&
  String((r.datos as Record<string, unknown>)[TABLAS[r.tabla as keyof typeof TABLAS]]) === r.clave

function Datos() {
  const [aviso, setAviso] = useState('')
  const exportar = async () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'gace', registros: await todosLosRegistros() })], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `gace-${aFecha(new Date())}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  const importar = async (f: File) => {
    try {
      const { app, registros } = JSON.parse(await f.text()) as { app?: string; registros?: Registro[] }
      if (app !== 'gace' || !Array.isArray(registros) || !registros.every(esRegistro)) throw new Error()
      if (!confirm('¿Recuperar esta copia? Lo que coincida se sustituye por lo que hay en ella.')) return
      await db.transaction('rw', Object.keys(TABLAS), () => aplicar(registros))
      setAviso('Copia recuperada.')
    } catch {
      setAviso('Ese archivo no es una copia de esta app.')
    }
  }
  const salir = async () => {
    await sincronizarYa()
    if ((!(await sincronizarYa()) || (await pendientes()).length) && !confirm('No se ha podido guardar todo en el servidor. Si sales ahora, lo pendiente de este dispositivo se pierde. ¿Salir?')) return
    await pedir('salir', {}).catch(() => {})
    guardarClave('')
    localStorage.removeItem('cuenta')
    await db.delete()
    location.reload()
  }
  return (
    <section>
      <h2 className="text-xl font-semibold">{cuenta ? 'Tu cuenta y tus datos' : 'Tus datos'}</h2>
      <p className="mt-2 max-w-[68ch] text-suave">{cuenta
        ? `Has entrado como ${cuenta.usuario}. Lo que haces se guarda en el servidor y aparece en tus otros dispositivos.${cuenta.rol === 'alumna' ? ' Quien administra la app ve tu avance, tus test y tu calendario, pero no el texto de tus notas ni de tus dudas.' : ''}`
        : 'Esta copia de la app no tiene servidor: tu progreso se guarda solo en este navegador.'}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Boton onClick={() => void exportar()}>Descargar una copia</Boton>
        <label className="inline-flex cursor-pointer items-center rounded-lg border border-linea bg-panel px-5 py-2.5 font-medium focus-within:outline-3 focus-within:outline-petroleo hover:bg-tenue">Recuperar una copia<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importar(f) }} /></label>
        {cuenta && <Boton variante="texto" onClick={() => void salir()}>Salir de la cuenta</Boton>}
      </div>
      <p role="status" className="mt-3">{aviso}</p>
    </section>
  )
}

export function Ajustes() {
  const ajustes = useLiveQuery(leerAjustes)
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
          <div className="mt-3 flex flex-wrap items-center gap-6">
            <input type="date" aria-label="Fecha del examen" value={ajustes.fechaExamen} className="rounded-lg border border-linea bg-panel px-3 py-2.5"
              onChange={(e) => { if (e.target.value) void guardarAjustes({ fechaExamen: e.target.value }) }} />
            <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-petroleo" checked={ajustes.fechaOficial} onChange={(e) => void guardarAjustes({ fechaOficial: e.target.checked })} />Es la fecha oficial</label>
          </div>
          {!ajustes.fechaOficial && <p className="mt-2 text-aviso">Es una estimación. Márcala como oficial cuando se publique en el BOE.</p>}
        </section>
        <fieldset>
          <legend className="text-xl font-semibold">Apariencia</legend>
          <div className="mt-3 flex flex-wrap gap-6">{TEMAS.map(([v, n]) => <label key={v} className="flex items-center gap-2"><input type="radio" name="apariencia" className="size-5 accent-petroleo" checked={apariencia === v} onChange={() => aplicar(v)} />{n}</label>)}</div>
        </fieldset>
        <section>
          <h2 className="text-xl font-semibold">Preguntas reportadas</h2>
          {reportes.length ? (
            <ul className="mt-2 divide-y divide-linea">
              {reportes.map((r) => <li key={r.pregunta} className="flex items-start justify-between gap-6 py-3"><span>{preguntaPorId.get(r.pregunta)?.enunciado ?? r.pregunta}{r.motivo && <span className="block text-suave">{r.motivo}</span>}</span><Boton className="shrink-0" onClick={() => void db.reportes.delete(r.pregunta)}>Volver a usarla</Boton></li>)}
            </ul>
          ) : <p className="mt-2 text-suave">Ninguna. Puedes reportar una desde su explicación.</p>}
        </section>
        <ClaveGemini />
        <section>
          <h2 className="mb-2 text-xl font-semibold">Reiniciar un bloque</h2>
          <Reiniciar hacer={reiniciarBloque} />
        </section>
        <Datos />
      </div>
    </>
  )
}
