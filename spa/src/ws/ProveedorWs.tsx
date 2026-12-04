// Proveedor del WebSocket compartido: conecta a /ws?token=..., reconecta con
// backoff exponencial con tope y reparte los eventos por `tipo`.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api } from '../api/servicios.ts'
import type { EventoWs, TipoEventoWs } from '../api/tipos.ts'
import { useAutenticacion } from '../autenticacion/useAutenticacion.ts'
import { ContextoWs, type EstadoWs, type OyenteWs, type ValorContextoWs } from './contextoWs.ts'
import { esperaReconexion, FALLOS_ANTES_DE_VERIFICAR, urlWebSocket } from './reconexion.ts'
import type { SocketBasico } from './socketSimulado.ts'

async function abrirSocket(token: string): Promise<SocketBasico> {
  if (import.meta.env.VITE_USAR_SIMULACION === '1') {
    // Import dinámico: el simulador no entra en el build de producción.
    const { crearSocketSimulado } = await import('./socketSimulado.ts')
    return crearSocketSimulado()
  }
  const real = new WebSocket(urlWebSocket(token))
  const envoltura: SocketBasico = {
    onopen: null,
    onmessage: null,
    onclose: null,
    close: () => real.close(),
  }
  real.onopen = () => envoltura.onopen?.()
  real.onmessage = (mensaje: MessageEvent<unknown>) => envoltura.onmessage?.({ data: String(mensaje.data) })
  real.onclose = () => envoltura.onclose?.()
  return envoltura
}

type ConjuntoOyentes = Map<TipoEventoWs, Set<(evento: EventoWs) => void>>

export function ProveedorWs({ children }: { children: ReactNode }) {
  const { estado: estadoSesion, token: tokenSesion } = useAutenticacion()
  // Solo se conecta con una sesión ya validada (no mientras se restaura).
  const token = estadoSesion === 'autenticado' ? tokenSesion : null
  const [estado, setEstado] = useState<EstadoWs>('desconectado')
  const oyentes = useRef<ConjuntoOyentes>(new Map())

  useEffect(() => {
    if (!token) return
    let activo = true
    let socket: SocketBasico | null = null
    let reintento: ReturnType<typeof setTimeout> | null = null
    let fallos = 0

    const conectar = async () => {
      if (!activo) return
      setEstado('conectando')
      const actual = await abrirSocket(token)
      if (!activo) {
        actual.close()
        return
      }
      socket = actual
      actual.onopen = () => {
        fallos = 0
        if (activo) setEstado('en_vivo')
      }
      actual.onmessage = (mensaje) => {
        let evento: EventoWs
        try {
          evento = JSON.parse(mensaje.data) as EventoWs
        } catch {
          return
        }
        oyentes.current.get(evento.tipo)?.forEach((oyente) => oyente(evento))
      }
      actual.onclose = () => {
        if (!activo || socket !== actual) return
        setEstado('desconectado')
        fallos += 1
        if (fallos === FALLOS_ANTES_DE_VERIFICAR) {
          // Si el token expiró, /auth/yo responde 401 y `pedir` cierra la sesión.
          api.yo().catch(() => undefined)
        }
        reintento = setTimeout(() => void conectar(), esperaReconexion(fallos - 1))
      }
    }

    void conectar()
    return () => {
      activo = false
      if (reintento !== null) clearTimeout(reintento)
      const ultimo = socket
      socket = null
      ultimo?.close()
    }
  }, [token])

  const suscribir = useCallback(<T extends TipoEventoWs>(tipo: T, oyente: OyenteWs<T>) => {
    const mapa = oyentes.current
    const conjunto = mapa.get(tipo) ?? new Set()
    const generico = oyente as (evento: EventoWs) => void
    conjunto.add(generico)
    mapa.set(tipo, conjunto)
    return () => {
      conjunto.delete(generico)
      if (conjunto.size === 0) mapa.delete(tipo)
    }
  }, [])

  // Sin sesión validada no hay socket: el estado es siempre «desconectado».
  const estadoVisible: EstadoWs = token ? estado : 'desconectado'
  const valor = useMemo<ValorContextoWs>(() => ({ estado: estadoVisible, suscribir }), [estadoVisible, suscribir])
  return <ContextoWs.Provider value={valor}>{children}</ContextoWs.Provider>
}
