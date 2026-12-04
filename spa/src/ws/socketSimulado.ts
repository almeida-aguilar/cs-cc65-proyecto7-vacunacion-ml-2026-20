// WebSocket simulado: emite `conectado` al abrir, `metricas` cada 5 s, una
// `prediccion` de una persona al azar cada 7 s y reenvía los eventos que publica
// el servidor simulado (predicciones, lotes, entrenamiento, logs y caídas de nodos).

import type { EventoWs } from '../api/tipos.ts'
import { datosMetricasSimuladas } from '../simulacion/clusterSimulado.ts'
import { escucharSimulado } from '../simulacion/eventosSimulados.ts'
import { personaAleatoria, predecirPersonaSimulada } from '../simulacion/impactoSimulado.ts'

export const INTERVALO_METRICAS_MS = 5000
const INTERVALO_PREDICCIONES_MS = 7000

/** Subconjunto de WebSocket que usa el proveedor. */
export interface SocketBasico {
  onopen: (() => void) | null
  onmessage: ((mensaje: { data: string }) => void) | null
  onclose: (() => void) | null
  close(): void
}

export function crearSocketSimulado(): SocketBasico {
  const temporizadores: ReturnType<typeof setTimeout>[] = []
  const intervalos: ReturnType<typeof setInterval>[] = []
  let dejarDeEscuchar: (() => void) | null = null

  const socket: SocketBasico = {
    onopen: null,
    onmessage: null,
    onclose: null,
    close() {
      temporizadores.forEach(clearTimeout)
      intervalos.forEach(clearInterval)
      dejarDeEscuchar?.()
      socket.onclose?.()
    },
  }

  const emitir = (tipo: 'conectado' | 'metricas') => {
    const evento: EventoWs<typeof tipo> = { tipo, fecha: new Date().toISOString(), datos: datosMetricasSimuladas() }
    socket.onmessage?.({ data: JSON.stringify(evento) })
  }

  const emitirPrediccionAleatoria = () => {
    const { factores: _f, contexto: _c, ejecucion_id: _e, ...datos } = predecirPersonaSimulada(personaAleatoria())
    const evento: EventoWs<'prediccion'> = { tipo: 'prediccion', fecha: new Date().toISOString(), datos }
    socket.onmessage?.({ data: JSON.stringify(evento) })
  }

  temporizadores.push(
    setTimeout(() => {
      socket.onopen?.()
      emitir('conectado')
      intervalos.push(setInterval(() => emitir('metricas'), INTERVALO_METRICAS_MS))
      intervalos.push(setInterval(emitirPrediccionAleatoria, INTERVALO_PREDICCIONES_MS))
      dejarDeEscuchar = escucharSimulado((evento) => socket.onmessage?.({ data: JSON.stringify(evento) }))
      emitirPrediccionAleatoria()
    }, 400),
  )
  return socket
}
