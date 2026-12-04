// WebSocket simulado: emite `conectado` al abrir y `metricas` cada 5 s.

import type { DatosMetricasWs, EventoWs } from '../api/tipos.ts'
import { metricas, nodosDetalle } from '../simulacion/ejemplos.ts'

export const INTERVALO_METRICAS_MS = 5000

/** Subconjunto de WebSocket que usa el proveedor. */
export interface SocketBasico {
  onopen: (() => void) | null
  onmessage: ((mensaje: { data: string }) => void) | null
  onclose: (() => void) | null
  close(): void
}

function variar(valor: number, amplitud: number): number {
  return Math.round((valor + (Math.random() - 0.5) * 2 * amplitud) * 100) / 100
}

function datosMetricas(): DatosMetricasWs {
  const ahora = new Date().toISOString()
  return {
    ...metricas.api,
    goroutines: Math.round(variar(27, 3)),
    memoria_mb: variar(41, 2),
    latencia: { ...metricas.api.latencia, mediana_ms: variar(1.06, 0.1), p95_ms: variar(1.6, 0.15) },
    nodos_detalle: nodosDetalle.map((nodo) => ({
      ...nodo,
      cpu_pct: Math.round(variar(nodo.cpu_pct, 6)),
      ultimo_latido: ahora,
    })),
  }
}

export function crearSocketSimulado(): SocketBasico {
  const temporizadores: ReturnType<typeof setTimeout>[] = []
  let intervalo: ReturnType<typeof setInterval> | null = null

  const socket: SocketBasico = {
    onopen: null,
    onmessage: null,
    onclose: null,
    close() {
      temporizadores.forEach(clearTimeout)
      if (intervalo !== null) clearInterval(intervalo)
      socket.onclose?.()
    },
  }

  const emitir = (tipo: 'conectado' | 'metricas') => {
    const evento: EventoWs<typeof tipo> = { tipo, fecha: new Date().toISOString(), datos: datosMetricas() }
    socket.onmessage?.({ data: JSON.stringify(evento) })
  }

  temporizadores.push(
    setTimeout(() => {
      socket.onopen?.()
      emitir('conectado')
      intervalo = setInterval(() => emitir('metricas'), INTERVALO_METRICAS_MS)
    }, 400),
  )
  return socket
}
