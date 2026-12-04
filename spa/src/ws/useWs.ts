// Hooks para usar el WebSocket compartido.

import { useContext, useEffect, useRef } from 'react'
import type { EventoWs, TipoEventoWs } from '../api/tipos.ts'
import { ContextoWs, type ValorContextoWs } from './contextoWs.ts'

/** Estado de la conexión y función de suscripción del socket compartido. */
export function useWs(): ValorContextoWs {
  const valor = useContext(ContextoWs)
  if (!valor) throw new Error('useWs debe usarse dentro de <ProveedorWs>')
  return valor
}

/** Ejecuta `oyente` con cada evento del tipo dado; se limpia al desmontar. */
export function useEventoWs<T extends TipoEventoWs>(tipo: T, oyente: (evento: EventoWs<T>) => void): void {
  const { suscribir } = useWs()
  const oyenteActual = useRef(oyente)
  useEffect(() => {
    oyenteActual.current = oyente
  })
  useEffect(() => suscribir(tipo, (evento) => oyenteActual.current(evento)), [suscribir, tipo])
}
