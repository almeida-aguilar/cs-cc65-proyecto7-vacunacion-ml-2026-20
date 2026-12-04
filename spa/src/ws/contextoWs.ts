// Contexto del único WebSocket de la aplicación.

import { createContext } from 'react'
import type { EventoWs, TipoEventoWs } from '../api/tipos.ts'

/** Estado de la conexión que muestra la pastilla del Topbar. */
export type EstadoWs = 'conectando' | 'en_vivo' | 'desconectado'

export type OyenteWs<T extends TipoEventoWs> = (evento: EventoWs<T>) => void

export interface ValorContextoWs {
  estado: EstadoWs
  /** Se suscribe a un tipo de evento; devuelve la función para anular la suscripción. */
  suscribir: <T extends TipoEventoWs>(tipo: T, oyente: OyenteWs<T>) => () => void
}

export const ContextoWs = createContext<ValorContextoWs | null>(null)
