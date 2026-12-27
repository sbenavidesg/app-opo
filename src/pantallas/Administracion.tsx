import { useCallback, useEffect, useRef, useState } from 'react'
import { cambiosAlReiniciar } from '../dominio/reinicio'
import { Aviso, Titulo } from '../componentes/base'
import { Reiniciar } from '../componentes/Reiniciar'
import { VistaAvance } from '../componentes/VistaAvance'
import { VistaCalendario } from '../componentes/VistaCalendario'
import { preguntaPorId } from '../datos/contenido'
import { pedir } from '../datos/cuenta'
import type { BloqueId } from '../dominio/tipos'
import { AJUSTES_INICIALES } from '../datos/db'
import { type DatosAlumna, useHoy, usePlan } from '../datos/plan'
import { mensajeDe } from './Entrar'

interface Alumna { usuario: string; ultima: number | null }
const VISTAS = { avance: 'Avance', calendario: 'Calendario', reportes: 'Preguntas reportadas', reiniciar: 'Reiniciar un bloque' } as const
const momento = (n: number) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short' }).format(n)

interface Cambio { tabla: string; clave: string; datos: string | null }
interface Copia { usuario: string; version: number; registros: Map<string, { tabla: string; clave: string; datos: unknown }> }

/** Pide solo lo nuevo desde la última vez. */
async function actualizar(copia: Copia) {
  for (let mas = true; mas; ) {
    const r = await pedir<{ version: number; mas: boolean; cambios: Cambio[] }>(`admin/datos?usuario=${encodeURIComponent(copia.usuario)}&desde=${copia.version}`)
    for (const c of r.cambios) {
      if (c.datos === null) copia.registros.delete(`${c.tabla}/${c.clave}`)
      else copia.registros.set(`${c.tabla}/${c.clave}`, { ...c, datos: JSON.parse(c.datos) })
    }
    copia.version = r.version
    mas = r.mas
  }
}

function agrupar(copia: Copia): DatosAlumna {
  const registros = [...copia.registros.values()]
  const de = <T,>(tabla: string) => registros.filter((r) => r.tabla === tabla).map((r) => r.datos as T)
  return {
    progreso: de('progreso'), intentos: de('resultados'), dias: de('dias'), hechas: de('hechas'), reportes: de('reportes'),
    sesiones: de<DatosAlumna['sesiones'][number]>('sesiones').sort((a, b) => b.inicio - a.inicio),
    ajustes: { ...AJUSTES_INICIALES, ...de<DatosAlumna['ajustes']>('ajustes')[0] },
  }
}

export function Administracion() {
  const hoy = useHoy()
  const [alumnas, setAlumnas] = useState<Alumna[]>()
  const [usuario, setUsuario] = useState('')
  const [datos, setDatos] = useState<DatosAlumna>()
  const [vista, setVista] = useState<keyof typeof VISTAS>('avance')
  const [fallo, setFallo] = useState('')
  const plan = usePlan(datos, hoy)
  const copia = useRef<Copia>(undefined)
  const cargar = useCallback(async (u: string) => {
    setAlumnas(await pedir<Alumna[]>('admin/usuarios'))
    if (!u) return
    if (copia.current?.usuario !== u) copia.current = { usuario: u, version: 0, registros: new Map() }
    const mia = copia.current
    await actualizar(mia)
    if (copia.current === mia) setDatos(agrupar(mia))
  }, [])
  useEffect(() => {
    let vigente = true
    const ir = () => cargar(usuario).then(() => vigente && setFallo(''), (e) => vigente && setFallo(mensajeDe(e)))
    void ir()
    const t = setInterval(() => { if (!document.hidden) void ir() }, 5 * 60_000)
    return () => { vigente = false; clearInterval(t) }
  }, [cargar, usuario])
  useEffect(() => { if (!usuario && alumnas?.[0]) setUsuario(alumnas[0].usuario) }, [alumnas, usuario])
  const reiniciar = async (bloque: BloqueId, conNotas: boolean) => {
    await cargar(usuario)
    const cambios = cambiosAlReiniciar(bloque, [...copia.current!.registros.values()], conNotas).map((c) => ({ ...c, datos: c.datos === null ? null : JSON.stringify(c.datos) }))
    for (let i = 0; i < cambios.length; i += 400) await pedir(`admin/cambiar?usuario=${encodeURIComponent(usuario)}`, { usuario, desde: 0, cambios: cambios.slice(i, i + 400) })
    await cargar(usuario)
  }
  const actual = alumnas?.find((a) => a.usuario === usuario)

  return (
    <>
      <Titulo nota={actual && (actual.ultima ? `Última actividad de ${actual.usuario}: ${momento(actual.ultima)}.` : `${actual.usuario} todavía no ha entrado.`)}>Administración</Titulo>
      {fallo && <div className="mb-6"><Aviso>{fallo}</Aviso></div>}
      {alumnas?.length === 0 && <p>No hay ninguna cuenta de alumna.</p>}
      {alumnas && alumnas.length > 1 && (
        <label className="mb-6 flex items-center gap-3">Alumna
          <select value={usuario} onChange={(e) => { setDatos(undefined); setUsuario(e.target.value) }} className="rounded-lg border border-linea bg-panel px-3 py-2.5">{alumnas.map((a) => <option key={a.usuario}>{a.usuario}</option>)}</select>
        </label>
      )}
      {datos && plan && (
        <>
          <div className="mb-8 flex flex-wrap gap-3">
            {(Object.keys(VISTAS) as (keyof typeof VISTAS)[]).map((v) => (
              <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)}
                className={`rounded-lg border px-4 py-2.5 ${vista === v ? 'border-petroleo bg-petroleo font-semibold text-sobre' : 'border-linea bg-panel hover:bg-tenue'}`}>{VISTAS[v]}</button>
            ))}
          </div>
          {vista === 'avance' && <VistaAvance datos={datos} enlazar={false} />}
          {vista === 'calendario' && <VistaCalendario datos={datos} plan={plan} hoy={hoy} editable={false} />}
          {vista === 'reportes' && (datos.reportes.length ? (
            <ul className="divide-y divide-linea border-y border-linea">
              {datos.reportes.map((r) => <li key={r.pregunta} className="py-3"><p>{preguntaPorId.get(r.pregunta)?.enunciado ?? r.pregunta}</p><p className="text-sm text-suave">{r.pregunta}{r.motivo && `. ${r.motivo}`}</p></li>)}
            </ul>
          ) : <p className="text-suave">No ha reportado ninguna.</p>)}
          {vista === 'reiniciar' && <Reiniciar hacer={reiniciar} />}
        </>
      )}
    </>
  )
}
