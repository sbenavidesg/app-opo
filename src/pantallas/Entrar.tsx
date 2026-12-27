import { useState } from 'react'
import { Aviso, Boton } from '../componentes/base'
import { abrirCuenta, type Cuenta, ErrorApi, pedir } from '../datos/cuenta'

export function mensajeDe(e: unknown): string {
  if (!(e instanceof ErrorApi)) return 'No hay conexión con el servidor. Comprueba internet y prueba otra vez.'
  if (e.codigo === 'clave') return 'El usuario o la clave no coinciden.'
  if (e.codigo === 'espera') return 'Demasiados intentos seguidos. Espera 15 minutos y prueba otra vez.'
  if (e.codigo === 'sin-configurar') return 'Faltan las cuentas: hay que añadir el secreto USUARIOS en Cloudflare.'
  return 'El servidor ha fallado. Prueba dentro de un rato.'
}

export function Entrar({ alEntrar, aviso }: { alEntrar: () => void; aviso?: string }) {
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [fallo, setFallo] = useState(aviso ?? '')
  const [ocupado, setOcupado] = useState(false)
  const campo = 'rounded-lg border border-linea bg-panel px-4 py-3'
  const enviar = async () => {
    setOcupado(true)
    setFallo('')
    try {
      if (!abrirCuenta(await pedir<Cuenta>('entrar', { usuario, clave }))) alEntrar()
    } catch (e) {
      setFallo(mensajeDe(e))
      setOcupado(false)
    }
  }
  return (
    <main className="grid min-h-screen place-items-center px-6">
      <form className="grid w-full max-w-sm gap-5" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
        <h1 className="text-3xl font-bold text-petroleo">Preparación GACE</h1>
        <label className="grid gap-1 font-medium">Usuario<input required value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={campo} /></label>
        <label className="grid gap-1 font-medium">Clave<input required type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" className={campo} /></label>
        <Boton type="submit" variante="principal" disabled={ocupado}>Entrar</Boton>
        <div role="alert">{fallo && <Aviso>{fallo}</Aviso>}</div>
      </form>
    </main>
  )
}
