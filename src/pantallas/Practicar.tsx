import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Boton, claseBoton, Titulo } from '../componentes/base'
import { bloques, examenes, preguntas, temas } from '../datos/contenido'
import { crearSesion, db } from '../datos/db'
import { puntuablesDeExamen } from '../dominio/puntuacion'
import { barajar, disponibles, elegirSimulacro, falladas } from '../dominio/seleccion'

const Fila = ({ titulo, children, accion }: { titulo: string; children: ReactNode; accion: ReactNode }) => (
  <section className="flex items-center justify-between gap-8 border-b border-linea py-6 last:border-0">
    <div className="max-w-[60ch]"><h2 className="text-xl font-semibold">{titulo}</h2><div className="mt-1 text-suave">{children}</div></div>
    <div className="shrink-0">{accion}</div>
  </section>
)

const tituloDe = (t: string) => `Examen oficial de ${t.toLowerCase()}`

export function Practicar() {
  const ir = useNavigate()
  const [alcance, setAlcance] = useState('todo')
  const [cuantas, setCuantas] = useState(20)
  const datos = useLiveQuery(async () => ({
    intentos: await db.resultados.toArray(),
    reportadas: new Set(await db.reportes.toCollection().primaryKeys()),
    abiertas: (await db.sesiones.filter((s) => s.fin === null).toArray()).sort((a, b) => b.inicio - a.inicio),
  }))
  if (!datos) return null
  const libres = disponibles(preguntas, datos.reportadas)
  const mal = falladas(datos.intentos)
  const porRepasar = libres.filter((p) => mal.has(p.id))
  const vistas = new Set(datos.intentos.map((i) => i.pregunta))
  const elegibles = libres.filter((p) => alcance === 'todo' || p.tema === alcance || p.tema.startsWith(`${alcance}-`))
  const nVistas = libres.filter((p) => vistas.has(p.id)).length
  const repetidas = Math.max(0, Math.min(100, libres.length) - (libres.length - nVistas))

  const abrir = async (s: Parameters<typeof crearSesion>[0]) => ir(`/sesion/${await crearSesion(s)}`)
  const test = (titulo: string, ps: typeof libres) =>
    abrir({ tipo: 'test', titulo, limiteMin: null, examen: null, preguntas: barajar(ps).sort((a, b) => Number(vistas.has(a.id)) - Number(vistas.has(b.id))).slice(0, cuantas).map((p) => p.id) })
  const nombre = alcance === 'todo' ? 'Test de todo el temario' : alcance.includes('-') ? `Test del tema ${alcance.replace('-0', '.').replace('-', '.')}` : `Test del bloque ${alcance}`
  const campo = 'rounded-lg border border-linea bg-panel px-3 py-2.5'

  return (
    <>
      <Titulo nota="Todas las preguntas son de los exámenes oficiales de mayo y julio de 2026.">Practicar</Titulo>
      {datos.abiertas.length > 0 && (
        <section className="mb-8 rounded-xl bg-tenue px-6 py-4">
          <h2 className="font-semibold">A medias</h2>
          <ul>
            {datos.abiertas.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-6 py-2">
                <span>{s.titulo}, pregunta {s.indice + 1} de {s.preguntas.length}</span>
                <span className="flex gap-4">
                  <Boton variante="texto" onClick={() => { if (confirm('¿Descartar esta sesión? Se perderán sus respuestas.')) void db.sesiones.delete(s.id) }}>Descartar</Boton>
                  <Link to={`/sesion/${s.id}`} className={claseBoton()}>Continuar</Link>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="rounded-xl border border-linea bg-panel px-6 xl:px-8">
        <Fila titulo="Test" accion={<Boton variante="principal" disabled={!elegibles.length} onClick={() => void test(nombre, elegibles)}>Empezar test</Boton>}>
          <p>Verás la explicación y el artículo después de cada respuesta. Salen antes las que no has visto.</p>
          <div className="mt-4 flex flex-wrap gap-4 text-tinta">
            <label className="grid gap-1 text-sm">Sobre
              <select value={alcance} onChange={(e) => setAlcance(e.target.value)} className={`${campo} w-72 xl:w-96`}>
                <option value="todo">Todo el temario, al azar</option>
                <optgroup label="Un bloque">{bloques.map((b) => <option key={b.id} value={b.id}>{b.id}. {b.titulo}</option>)}</optgroup>
                {bloques.map((b) => (
                  <optgroup key={b.id} label={`Un tema del bloque ${b.id}`}>{temas.filter((t) => t.bloque === b.id).map((t) => <option key={t.id} value={t.id}>{t.bloque}.{t.numero} {t.titulo}</option>)}</optgroup>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Preguntas
              <select value={cuantas} onChange={(e) => setCuantas(Number(e.target.value))} className={campo}>{[10, 20, 30, 50].map((n) => <option key={n}>{n}</option>)}</select>
            </label>
          </div>
          <p className="mt-2 text-sm">Hay {elegibles.length} disponibles{elegibles.length < cuantas ? ', así que el test será más corto' : ''}.</p>
        </Fila>
        <Fila titulo="Solo las falladas" accion={<Boton disabled={!porRepasar.length} onClick={() => void test('Repaso de falladas', porRepasar)}>Repasar falladas</Boton>}>
          {porRepasar.length ? `Tienes ${porRepasar.length} por repasar. Salen de aquí cuando las aciertas.` : 'Ahora mismo no tienes ninguna pendiente.'}
        </Fila>
        <Fila titulo="Simulacro" accion={<Boton onClick={() => void abrir({ tipo: 'simulacro', titulo: 'Simulacro', limiteMin: 100, examen: null, preguntas: elegirSimulacro(libres, examenes, vistas).map((p) => p.id) })}>Empezar simulacro</Boton>}>
          <p>100 preguntas en 100 minutos, sin pistas y con penalización. Cada bloque pesa lo mismo que en los exámenes oficiales.</p>
          {repetidas > 0 && <p className="mt-1 text-aviso">Ya has visto al menos {repetidas} de las que saldrán, así que el resultado será algo optimista.</p>}
        </Fila>
        {examenes.map((e) => (
          <Fila key={e.id} titulo={tituloDe(e.titulo)} accion={<Boton onClick={() => void abrir({ tipo: 'examen', titulo: tituloDe(e.titulo), limiteMin: 100, examen: e.id, preguntas: puntuablesDeExamen(e) })}>Hacer el examen</Boton>}>
            Con la plantilla definitiva.{' '}
            {e.anuladas.length > 0 && `La pregunta ${e.anuladas.map((a) => Number(a.slice(-3))).join(', ')} se anuló y la sustituye la primera de reserva.`}
          </Fila>
        ))}
      </div>
    </>
  )
}
