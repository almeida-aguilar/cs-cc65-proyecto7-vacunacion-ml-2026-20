// Entrenamiento distribuido simulado: imita POST /train de internal/api
// (202, 409 si ya hay uno en curso, 400 con negativos, 503 sin nodos) y emite
// inicio → progreso por época → fin (o error) como el WebSocket real. Guarda
// las ejecuciones para /ejecuciones, /ejecuciones/{id}/metricas y /metrics.

import type {
  ConfiguracionEntrenamiento,
  Ejecucion,
  Metrica,
  MetricasEvaluacion,
  PeticionEntrenamiento,
  RespuestaMetricas,
} from '../api/tipos.ts'
import {
  datosMetricasSimuladas,
  entrenandoSimulado,
  marcarEntrenandoSimulado,
  nodosSanosSimulados,
  registrarLogSimulado,
} from './clusterSimulado.ts'
import { evaluacion, metricas as metricasBase } from './ejemplos.ts'
import { publicarSimulado } from './eventosSimulados.ts'

/** Valores por defecto de peticionEntrenamiento.valoresPorDefecto. */
export const DEFECTOS_ENTRENAMIENTO = { epocas: 10, lote: 1024, tasa: 0.1, peso_positivo: 12.43, semilla: 42 }

const MS_POR_EPOCA = 700
const FECHA_CERO = '0001-01-01T00:00:00Z'
const FILAS_TOTALES = 1199305

interface EjecucionGuardada {
  ejecucion: Ejecucion
  metricas: Metrica[]
}

/** Más recientes primero, como UltimasEjecuciones. */
const ejecuciones: EjecucionGuardada[] = []
let evaluacionVigente: MetricasEvaluacion | undefined
let ejecucionModelo = 'ej-1130'

/** Generador pseudoaleatorio con semilla (mulberry32) para curvas repetibles. */
function aleatorioConSemilla(semilla: number): () => number {
  let estado = semilla >>> 0
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0
    let t = estado
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function configuracion(peticion: Required<PeticionEntrenamiento>): ConfiguracionEntrenamiento {
  return {
    tasa_aprendizaje: peticion.tasa,
    decaimiento: 0,
    epocas: peticion.epocas,
    tamano_lote: peticion.lote,
    l2: 0,
    peso_clase_positiva: peticion.peso_positivo,
    semilla: peticion.semilla,
    tolerancia: 0,
    paciencia: 0,
    mejora_minima: 0,
  }
}

/**
 * Pérdida logarítmica creíble para la época `epoca`: baja rápido al principio
 * y se estabiliza cerca de 0,440 (más rápido con tasa alta y lote chico).
 */
function metricaDeEpoca(
  ejecucionId: string,
  epoca: number,
  peticion: Required<PeticionEntrenamiento>,
  nodos: number,
  aleatorio: () => number,
  mejorHastaAhora: number,
  fecha: Date,
): Metrica {
  const velocidad = Math.min(2.5, 0.9 * (peticion.tasa / 0.1) * Math.sqrt(1024 / peticion.lote))
  const ruido = (aleatorio() - 0.5) * 0.0008
  const perdida = 0.4398 + 0.027 * Math.exp(-velocidad * (epoca - 1)) + ruido
  const perdidaValidacion = perdida + 0.0012 + (aleatorio() - 0.5) * 0.0016
  const auc = 0.8755 - 0.0048 * Math.exp(-0.8 * velocidad * (epoca - 1)) + (aleatorio() - 0.5) * 0.0004
  return {
    id: `${ejecucionId}-${epoca}`,
    ejecucion_id: ejecucionId,
    epoca,
    perdida: Math.round(perdida * 1e4) / 1e4,
    nodos,
    duracion_ms: Math.round(126 + aleatorio() * 14),
    validacion: { ...evaluacion, perdida_log: Math.round(perdidaValidacion * 1e4) / 1e4, auc: Math.round(auc * 1e4) / 1e4 },
    es_mejor: perdidaValidacion < mejorHastaAhora,
    fecha: fecha.toISOString(),
  }
}

function idEjecucion(fecha: Date): string {
  const dos = (valor: number) => String(valor).padStart(2, '0')
  return `ej-${fecha.getFullYear()}${dos(fecha.getMonth() + 1)}${dos(fecha.getDate())}-${dos(fecha.getHours())}${dos(fecha.getMinutes())}${dos(fecha.getSeconds())}`
}

/** Ejecución ya terminada con su curva completa (historial inicial). */
function ejecucionPasada(
  id: string,
  inicio: string,
  parcial: Partial<PeticionEntrenamiento>,
  error?: string,
): EjecucionGuardada {
  const peticion = { ...DEFECTOS_ENTRENAMIENTO, ...parcial }
  const aleatorio = aleatorioConSemilla(peticion.semilla + inicio.length + id.charCodeAt(id.length - 1))
  const fechaInicio = new Date(inicio)
  const metricas: Metrica[] = []
  let mejor = Infinity
  let mejorEpoca = 0
  if (!error) {
    for (let epoca = 1; epoca <= peticion.epocas; epoca += 1) {
      const fecha = new Date(fechaInicio.getTime() + epoca * 135)
      const metrica = metricaDeEpoca(id, epoca, peticion, 2, aleatorio, mejor, fecha)
      if (metrica.es_mejor) {
        mejor = metrica.validacion?.perdida_log ?? mejor
        mejorEpoca = epoca
      }
      metricas.push(metrica)
    }
  }
  const segundos = error ? 0.03 : metricas.reduce((suma, metrica) => suma + metrica.duracion_ms, 0) / 1000
  return {
    ejecucion: {
      id,
      estado: error ? 'fallida' : 'terminada',
      configuracion: configuracion(peticion),
      nodos: 2,
      filas_totales: error ? 0 : FILAS_TOTALES,
      mejor_epoca: mejorEpoca,
      segundos,
      ...(error ? { error } : {}),
      inicio,
      fin: new Date(fechaInicio.getTime() + segundos * 1000 + 40).toISOString(),
    },
    metricas,
  }
}

ejecuciones.push(
  ejecucionPasada('ej-20261130-0951', '2026-11-30T09:51:02Z', {}),
  ejecucionPasada('ej-20261129-1714', '2026-11-29T17:14:40Z', { tasa: 0.05, lote: 2048 }),
  ejecucionPasada(
    'ej-20261128-1102',
    '2026-11-28T11:02:11Z',
    {},
    'no se pudo conectar con los nodos: dial tcp nodo2:9001: connect: connection refused',
  ),
  ejecucionPasada('ej-20261127-1630', '2026-11-27T16:30:05Z', { epocas: 30, lote: 4096 }),
)

/** Respuesta del entrenamiento simulado: código HTTP y cuerpo. */
export interface ResultadoSimulado {
  estado: number
  cuerpo: unknown
}

/** POST /train simulado. */
export function iniciarEntrenamientoSimulado(cuerpo: PeticionEntrenamiento | undefined): ResultadoSimulado {
  const enviada = cuerpo ?? {}
  const peticion: Required<PeticionEntrenamiento> = {
    epocas: enviada.epocas || DEFECTOS_ENTRENAMIENTO.epocas,
    lote: enviada.lote || DEFECTOS_ENTRENAMIENTO.lote,
    tasa: enviada.tasa || DEFECTOS_ENTRENAMIENTO.tasa,
    peso_positivo: enviada.peso_positivo || DEFECTOS_ENTRENAMIENTO.peso_positivo,
    semilla: enviada.semilla || DEFECTOS_ENTRENAMIENTO.semilla,
  }
  if (peticion.epocas < 0 || peticion.lote < 0 || peticion.tasa < 0 || peticion.peso_positivo < 0) {
    return { estado: 400, cuerpo: { error: 'los hiperparámetros no pueden ser negativos' } }
  }
  if (entrenandoSimulado()) {
    registrarLogSimulado('api', 'POST /train 409: ya hay un entrenamiento en curso')
    return { estado: 409, cuerpo: { error: 'ya hay un entrenamiento en curso' } }
  }
  marcarEntrenandoSimulado(true)

  const inicio = new Date()
  const id = idEjecucion(inicio)
  const guardada: EjecucionGuardada = {
    ejecucion: {
      id,
      estado: 'en_curso',
      configuracion: configuracion(peticion),
      nodos: 2,
      filas_totales: 0,
      mejor_epoca: 0,
      segundos: 0,
      inicio: inicio.toISOString(),
      fin: FECHA_CERO,
    },
    metricas: [],
  }
  ejecuciones.unshift(guardada)
  registrarLogSimulado('api', `POST /train 202 ${id}`)
  correrEntrenamiento(guardada, peticion)
  return { estado: 202, cuerpo: { id, estado: 'en_curso', nodos: 2 } }
}

/** Corre las épocas con temporizadores y publica los eventos del WebSocket. */
function correrEntrenamiento(guardada: EjecucionGuardada, peticion: Required<PeticionEntrenamiento>): void {
  const { ejecucion } = guardada
  const aleatorio = aleatorioConSemilla(peticion.semilla)
  let mejor = Infinity

  const terminarConError = (mensaje: string) => {
    registrarLogSimulado('api', `entrenamiento ${ejecucion.id} fallido: ${mensaje}`)
    ejecucion.estado = 'fallida'
    ejecucion.error = mensaje
    ejecucion.fin = new Date().toISOString()
    ejecucion.segundos = (Date.now() - new Date(ejecucion.inicio).getTime()) / 1000
    marcarEntrenandoSimulado(false)
    publicarSimulado('error', { ...ejecucion })
  }

  setTimeout(() => {
    publicarSimulado('inicio', { ...ejecucion })
    const sanos = nodosSanosSimulados()
    if (sanos.length === 0) {
      setTimeout(() => terminarConError('no se pudo conectar con los nodos: ningún nodo respondió'), 300)
      return
    }
    ejecucion.nodos = sanos.length
    ejecucion.filas_totales = FILAS_TOTALES

    const correrEpoca = (epoca: number) => {
      const nodos = nodosSanosSimulados().length
      if (nodos === 0) {
        terminarConError('falló el entrenamiento: no quedan nodos activos')
        return
      }
      const metrica = metricaDeEpoca(ejecucion.id, epoca, peticion, nodos, aleatorio, mejor, new Date())
      if (metrica.es_mejor) {
        mejor = metrica.validacion?.perdida_log ?? mejor
        ejecucion.mejor_epoca = epoca
      }
      guardada.metricas.push(metrica)
      publicarSimulado('progreso', metrica)
      if (epoca < peticion.epocas) {
        setTimeout(() => correrEpoca(epoca + 1), MS_POR_EPOCA)
        return
      }
      setTimeout(() => {
        ejecucion.estado = 'terminada'
        ejecucion.fin = new Date().toISOString()
        ejecucion.segundos = guardada.metricas.reduce((suma, actual) => suma + actual.duracion_ms, 0) / 1000
        evaluacionVigente = { ...evaluacion }
        ejecucionModelo = ejecucion.id
        marcarEntrenandoSimulado(false)
        registrarLogSimulado('api', `entrenamiento ${ejecucion.id} terminado: mejor época ${ejecucion.mejor_epoca}`)
        publicarSimulado('fin', { ejecucion: { ...ejecucion }, evaluacion: evaluacionVigente })
      }, 250)
    }
    setTimeout(() => correrEpoca(1), MS_POR_EPOCA)
  }, 150)
}

/** GET /ejecuciones?limite=N simulado. */
export function ejecucionesSimuladas(limite = 20): Ejecucion[] {
  return ejecuciones.slice(0, limite).map((guardada) => ({ ...guardada.ejecucion }))
}

/** GET /ejecuciones/{id}/metricas simulado (null si no existe). */
export function metricasEjecucionSimulada(id: string): { ejecucion: Ejecucion; metricas: Metrica[] } | null {
  const guardada = ejecuciones.find((candidata) => candidata.ejecucion.id === id)
  if (!guardada) return null
  return { ejecucion: { ...guardada.ejecucion }, metricas: [...guardada.metricas] }
}

/** GET /metrics simulado con el estado actual del clúster y la última ejecución. */
export function metricasSimuladas(): RespuestaMetricas {
  const { nodos_detalle, ...api } = datosMetricasSimuladas()
  const ultima = ejecuciones[0]
  return {
    ...metricasBase,
    modelo: { ...metricasBase.modelo, ejecucion_id: ejecucionModelo },
    cluster: { ...metricasBase.cluster, entrenando: entrenandoSimulado(), nodos_detalle },
    api,
    ultima_ejecucion: ultima ? { ...ultima.ejecucion } : null,
    metricas: ultima ? [...ultima.metricas] : [],
    ...(evaluacionVigente ? { evaluacion: evaluacionVigente } : {}),
  }
}
