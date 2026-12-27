import { useState } from 'react'
import { bloques } from '../datos/contenido'
import type { BloqueId } from '../dominio/tipos'
import { Aviso, Boton } from './base'

export function Reiniciar({ hacer }: { hacer: (bloque: BloqueId, conNotas: boolean) => Promise<unknown> }) {
  const [bloque, setBloque] = useState<BloqueId>('I')
  const [conNotas, setConNotas] = useState(false)
  const [paso, setPaso] = useState<'elegir' | 'confirmar' | 'hecho' | 'fallo'>('elegir')
  const b = bloques.find((x) => x.id === bloque)!
  return (
    <div className="grid gap-4">
      <p className="max-w-[68ch] text-suave">Borra el estado de sus temas, sus respuestas, las dudas a Gemini y lo marcado en el calendario. Los demás bloques no cambian.</p>
      <div className="flex flex-wrap items-center gap-4">
        <select aria-label="Bloque que se reinicia" value={bloque} onChange={(e) => { setBloque(e.target.value as BloqueId); setPaso('elegir') }} className="max-w-full rounded-lg border border-linea bg-panel px-3 py-2.5">
          {bloques.map((x) => <option key={x.id} value={x.id}>{x.id}. {x.titulo}</option>)}
        </select>
        <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-petroleo" checked={conNotas} onChange={(e) => setConNotas(e.target.checked)} />Borrar también las notas</label>
        {paso !== 'confirmar' && <Boton onClick={() => setPaso('confirmar')}>Reiniciar bloque</Boton>}
      </div>
      <div role="status">
        {paso === 'confirmar' && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-aviso-fondo px-5 py-4">
            <p>¿Reiniciar el bloque {b.id}? No se puede deshacer.</p>
            <div className="flex gap-3">
              <Boton onClick={() => setPaso('elegir')}>Cancelar</Boton>
              <Boton variante="principal" onClick={() => void hacer(bloque, conNotas).then(() => setPaso('hecho'), () => setPaso('fallo'))}>Sí, reiniciar</Boton>
            </div>
          </div>
        )}
        {paso === 'hecho' && <p className="text-bien">El bloque {b.id} está como el primer día.</p>}
        {paso === 'fallo' && <Aviso>No se ha podido reiniciar. Comprueba la conexión y prueba otra vez.</Aviso>}
      </div>
    </div>
  )
}
