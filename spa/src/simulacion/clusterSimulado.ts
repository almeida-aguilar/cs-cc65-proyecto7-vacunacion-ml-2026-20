// Clúster simulado: telemetría de los nodos (con caídas a pedido), métricas de
// la API y búfer de logs. Imita el sondeo de internal/api/cluster.go: un nodo
// caído conserva su último latido y lleva el error del sondeo.
//
// Un nodo cae con el botón «Simular caída» de /cluster o abriendo la SPA con
// `?nodo_caido=nodo-2` en la URL (solo en modo simulado).

import type { DatosMetricasWs, DetalleNodo, RegistroLog } from '../api/tipos.ts'
import { metricas, nodosDetalle, registros } from './ejemplos.ts'
import { publicarSimulado } from './eventosSimulados.ts'

const CAPACIDAD_LOGS = 200
const PARAMETRO_CAIDA = 'nodo_caido'

const caidosManual = new Set<string>()
const ultimoLatido = new Map<string, string>()
const estadoAnterior = new Map<string, DetalleNodo['estado']>()
const logs: RegistroLog[] = [...registros]
let entrenando = false

/** El entrenamiento simulado avisa aquí si está corriendo (sube la CPU de los nodos). */
export function marcarEntrenandoSimulado(valor: boolean): void {
  entrenando = valor
}

export function entrenandoSimulado(): boolean {
  return entrenando
}

function variar(valor: number, amplitud: number): number {
  return Math.round((valor + (Math.random() - 0.5) * 2 * amplitud) * 100) / 100
}

/** Nodos caídos: los alternados con el botón más el de `?nodo_caido=` en la URL. */
function nodosCaidos(): Set<string> {
  const caidos = new Set(caidosManual)
  const desdeUrl = new URLSearchParams(window.location.search).get(PARAMETRO_CAIDA)
  if (desdeUrl) caidos.add(desdeUrl)
  return caidos
}

/** Guarda una línea en el búfer de logs y la publica como evento `log`. */
export function registrarLogSimulado(origen: string, mensaje: string): void {
  logs.push({ fecha: new Date().toISOString(), origen, mensaje })
  if (logs.length > CAPACIDAD_LOGS) logs.shift()
  publicarSimulado('log', { origen, mensaje })
}

/** Últimas `limite` líneas en orden cronológico (GET /admin/logs). */
export function logsSimulados(limite = CAPACIDAD_LOGS): RegistroLog[] {
  return logs.slice(-limite)
}

/** Estado actual de cada nodo; registra en el log los cambios healthy ↔ caído. */
export function nodosSimulados(): DetalleNodo[] {
  const caidos = nodosCaidos()
  const ahora = new Date().toISOString()
  return nodosDetalle.map((nodo) => {
    const direccionEstado = nodo.direccion.replace(/:\d+$/, ':9101')
    const caido = caidos.has(nodo.id)
    const estado: DetalleNodo['estado'] = caido ? 'caido' : 'healthy'
    if (estadoAnterior.has(nodo.id) && estadoAnterior.get(nodo.id) !== estado) {
      registrarLogSimulado(
        'cluster',
        caido
          ? `${nodo.id} (${direccionEstado}) no responde: no se pudo consultar el nodo: connect: connection refused`
          : `${nodo.id} (${direccionEstado}) responde: estado healthy`,
      )
    }
    estadoAnterior.set(nodo.id, estado)
    if (!caido) ultimoLatido.set(nodo.id, ahora)
    const cpuBase = entrenando ? nodo.cpu_pct : 6
    return {
      ...nodo,
      direccion_estado: direccionEstado,
      estado,
      cpu_pct: caido ? nodo.cpu_pct : Math.max(1, Math.round(variar(cpuBase, entrenando ? 6 : 2))),
      memoria_mb: caido ? nodo.memoria_mb : variar(nodo.memoria_mb, 1.5),
      segundos_activo: 812,
      ultimo_latido: ultimoLatido.get(nodo.id) ?? null,
      ...(caido
        ? {
            error: `no se pudo consultar el nodo: Get "http://${direccionEstado}/estado": dial tcp ${direccionEstado}: connect: connection refused`,
          }
        : {}),
    }
  })
}

/** Cuántos nodos responden ahora (para el entrenamiento simulado). */
export function nodosSanosSimulados(): DetalleNodo[] {
  const caidos = nodosCaidos()
  return nodosDetalle.filter((nodo) => !caidos.has(nodo.id))
}

/** Evento `metricas`/`conectado`: infoAPI con valores que varían un poco + nodos. */
export function datosMetricasSimuladas(): DatosMetricasWs {
  const serie = metricas.api.latencia.serie.map((valor) => variar(valor, 0.08))
  const ordenada = [...serie].sort((a, b) => a - b)
  return {
    ...metricas.api,
    goroutines: Math.round(variar(entrenando ? 34 : 27, 3)),
    memoria_mb: variar(entrenando ? 58 : 41, 2),
    latencia: {
      ...metricas.api.latencia,
      serie,
      mediana_ms: ordenada[Math.floor(ordenada.length / 2)] ?? 1.06,
      p95_ms: ordenada[Math.floor(ordenada.length * 0.95)] ?? 1.6,
      maxima_ms: ordenada[ordenada.length - 1] ?? 2.2,
    },
    nodos_detalle: nodosSimulados(),
  }
}

/** Alterna la caída de un nodo y publica enseguida las métricas nuevas. */
export function alternarCaidaNodoSimulado(id: string): void {
  if (caidosManual.has(id)) caidosManual.delete(id)
  else caidosManual.add(id)
  publicarSimulado('metricas', datosMetricasSimuladas())
}

/** Ids de los nodos simulados y si están caídos (para el panel de pruebas). */
export function resumenNodosSimulados(): { id: string; caido: boolean }[] {
  const caidos = nodosCaidos()
  return nodosDetalle.map((nodo) => ({ id: nodo.id, caido: caidos.has(nodo.id) }))
}
