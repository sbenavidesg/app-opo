import { Titulo } from '../componentes/base'
import { VistaAvance } from '../componentes/VistaAvance'
import { useDatos } from '../datos/plan'

export function Avance() {
  const datos = useDatos()
  return datos ? <><Titulo>Mi avance</Titulo><VistaAvance datos={datos} enlazar /></> : null
}
