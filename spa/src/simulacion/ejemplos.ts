// Respuestas de ejemplo tomadas del contrato TB2 y de las pantallas de Figma.
// Solo se usan en modo simulado; no son resultados reales.

import type {
  DatosMetricasWs,
  Ejecucion,
  EvaluacionReferencia,
  FilaEscalamiento,
  Metrica,
  MetricasEvaluacion,
  RegistroLog,
  RespuestaMetricas,
  RespuestaSalud,
  ResumenImpacto,
} from '../api/tipos.ts'

export const salud: RespuestaSalud = {
  estado: 'ok',
  modelo_cargado: true,
  variables: 50,
  umbral: 0.48,
  nodos_configurados: 2,
  entrenando: false,
  segundos_activo: 812.3,
}

// Cifras de internal/impacto/datos/resumen.json.
export const resumenImpacto: ResumenImpacto = {
  personas: 30654524,
  desertores: 2020252,
  tasa: 0.0659,
  rural: { personas: 4756338, tasa: 0.0869 },
  urbana: { personas: 25898186, tasa: 0.062 },
  riesgo_relativo: 1.4,
  diferencia_pp: 2.49,
  ic95_pp: [2.46, 2.51],
  modelo_referencia: { auc: 0.878, sensibilidad: 0.814, umbral: 0.48 },
  por_edad_zona: [
    { grupo: '0-4', tasa_urbana: 0.573, tasa_rural: 0.505, razon: 0.88 },
    { grupo: '5-11', tasa_urbana: 0.17, tasa_rural: 0.179, razon: 1.05 },
    { grupo: '12-17', tasa_urbana: 0.064, tasa_rural: 0.096, razon: 1.5 },
    { grupo: '18-29', tasa_urbana: 0.046, tasa_rural: 0.067, razon: 1.45 },
    { grupo: '30-39', tasa_urbana: 0.039, tasa_rural: 0.057, razon: 1.46 },
    { grupo: '40-49', tasa_urbana: 0.03, tasa_rural: 0.05, razon: 1.69 },
    { grupo: '50-59', tasa_urbana: 0.024, tasa_rural: 0.045, razon: 1.88 },
    { grupo: '60-69', tasa_urbana: 0.021, tasa_rural: 0.039, razon: 1.86 },
    { grupo: '70+', tasa_urbana: 0.026, tasa_rural: 0.036, razon: 1.4 },
  ],
  por_fabricante: [
    { fabricante: 'PFIZER', personas: 11528498, tasa: 0.03 },
    { fabricante: 'SINOPHARM', personas: 8977154, tasa: 0.023 },
    { fabricante: 'ASTRAZENECA', personas: 1417354, tasa: 0.02 },
    { fabricante: 'MODERNA', personas: 632, tasa: 0.821 },
    { fabricante: 'DESCONOCIDO', personas: 8730886, tasa: 0.164 },
  ],
  por_trimestre: [
    { trimestre: '2020T3', personas: 189, tasa: 0.0 },
    { trimestre: '2020T4', personas: 1362, tasa: 0.123 },
    { trimestre: '2021T1', personas: 666487, tasa: 0.005 },
    { trimestre: '2021T2', personas: 3873210, tasa: 0.009 },
    { trimestre: '2021T3', personas: 11996024, tasa: 0.012 },
    { trimestre: '2021T4', personas: 8289020, tasa: 0.054 },
    { trimestre: '2022T1', personas: 4022372, tasa: 0.125 },
    { trimestre: '2022T2', personas: 704744, tasa: 0.337 },
    { trimestre: '2022T3', personas: 329860, tasa: 0.541 },
    { trimestre: '2022T4', personas: 340168, tasa: 0.454 },
    { trimestre: '2023T1', personas: 185328, tasa: 0.59 },
    { trimestre: '2023T2', personas: 84658, tasa: 0.839 },
    { trimestre: '2023T3', personas: 31683, tasa: 0.77 },
    { trimestre: '2023T4', personas: 40979, tasa: 0.813 },
    { trimestre: '2024T1', personas: 58896, tasa: 0.907 },
    { trimestre: '2024T2', personas: 7291, tasa: 0.919 },
    { trimestre: '2024T3', personas: 10179, tasa: 0.962 },
    { trimestre: '2024T4', personas: 1371, tasa: 0.964 },
    { trimestre: '2025T1', personas: 1050, tasa: 0.915 },
    { trimestre: '2025T2', personas: 5066, tasa: 0.938 },
    { trimestre: '2025T3', personas: 4587, tasa: 0.924 },
  ],
}

export const evaluacion: MetricasEvaluacion = {
  matriz: { vp: 1246, fp: 4667, vn: 13840, fn: 247 },
  n: 20000,
  umbral: 0.48,
  exactitud: 0.754,
  precision: 0.236,
  sensibilidad: 0.814,
  especificidad: 0.788,
  f1: 0.366,
  perdida_log: 0.44,
  auc: 0.878,
}

// reports/go/completo_metricas.json (entrenamiento completo del PC3), resumido.
export const evaluacionReferencia: EvaluacionReferencia = {
  metricas_validacion: {
    matriz: { vp: 9127, fp: 29167, vn: 109472, fn: 2209 },
    n: 149975,
    umbral: 0.48,
    exactitud: 0.7908,
    precision: 0.2383,
    sensibilidad: 0.8051,
    especificidad: 0.7896,
    f1: 0.3678,
    perdida_log: 0.4412,
    auc: 0.8752,
  },
  metricas_prueba: {
    matriz: { vp: 9096, fp: 29378, vn: 109429, fn: 2072 },
    n: 149975,
    umbral: 0.48,
    exactitud: 0.7903,
    precision: 0.2364,
    sensibilidad: 0.8145,
    especificidad: 0.7884,
    f1: 0.3665,
    perdida_log: 0.4393,
    auc: 0.8783,
  },
  umbral: 0.48,
  mejor_epoca: 5,
  filas_train: 1199305,
  filas_validacion: 149975,
  filas_prueba: 149975,
  num_variables: 50,
}

export const ejecucion: Ejecucion = {
  id: 'ej-20261130-0951',
  estado: 'terminada',
  configuracion: {
    tasa_aprendizaje: 0.1,
    decaimiento: 0,
    epocas: 10,
    tamano_lote: 1024,
    l2: 0,
    peso_clase_positiva: 12.43,
    semilla: 42,
    tolerancia: 0,
    paciencia: 3,
    mejora_minima: 0,
  },
  nodos: 2,
  filas_totales: 1199305,
  mejor_epoca: 5,
  segundos: 1.4,
  inicio: '2026-11-30T09:51:02Z',
  fin: '2026-11-30T09:51:04Z',
}

export const metricasEjecucion: Metrica[] = [
  {
    id: 'ej-20261130-0951-1',
    ejecucion_id: 'ej-20261130-0951',
    epoca: 1,
    perdida: 0.4665,
    nodos: 2,
    duracion_ms: 134,
    es_mejor: true,
    fecha: '2026-11-30T09:51:03Z',
  },
]

export const nodosDetalle: DatosMetricasWs['nodos_detalle'] = [
  {
    id: 'nodo-1',
    direccion: 'nodo1:9001',
    estado: 'healthy',
    filas: 599653,
    cpu_pct: 74,
    memoria_mb: 120.5,
    goroutines: 18,
    ultimo_latido: '2026-11-30T09:51:04Z',
  },
  {
    id: 'nodo-2',
    direccion: 'nodo2:9001',
    estado: 'healthy',
    filas: 599652,
    cpu_pct: 71,
    memoria_mb: 118.2,
    goroutines: 17,
    ultimo_latido: '2026-11-30T09:51:04Z',
  },
]

const serieLatencias = Array.from({ length: 100 }, (_, indice) => 1 + ((indice * 37) % 11) / 20)

export const metricas: RespuestaMetricas = {
  modelo: { cargado: true, variables: 50, umbral: 0.48, ejecucion_id: 'ej-1130' },
  cluster: {
    nodos_configurados: 2,
    nodos: ['nodo1:9001', 'nodo2:9001'],
    entrenando: false,
    nodos_detalle: nodosDetalle,
  },
  api: {
    cache_activa: true,
    origenes: { calculadas: 1284, cache: 3912, mongo: 96 },
    latencia: {
      muestras: 100,
      total_predicciones: 5292,
      mediana_ms: 1.06,
      p95_ms: 1.6,
      maxima_ms: 2.2,
      serie: serieLatencias,
    },
    clientes_ws: 1,
    predicciones_descartadas: 0,
    goroutines: 27,
    cpus: 8,
    memoria_mb: 41,
    segundos_activo: 812.3,
  },
  ultima_ejecucion: ejecucion,
  metricas: metricasEjecucion,
  evaluacion_referencia: evaluacionReferencia,
}

export const registros: RegistroLog[] = [
  { fecha: '2026-11-30T09:50:58Z', origen: 'api', mensaje: 'escuchando en :8080' },
  { fecha: '2026-11-30T09:50:58Z', origen: 'api', mensaje: 'nodos: nodo1:9001, nodo2:9001' },
  { fecha: '2026-11-30T09:50:59Z', origen: 'api', mensaje: 'caché Redis activa (TTL 10 min)' },
  { fecha: '2026-11-30T09:50:59Z', origen: 'api', mensaje: 'MongoDB: índices verificados' },
  { fecha: '2026-11-30T09:51:00Z', origen: 'cluster', mensaje: 'nodo-1 (nodo1:9101) responde: estado healthy' },
  { fecha: '2026-11-30T09:51:00Z', origen: 'cluster', mensaje: 'nodo-2 (nodo2:9101) responde: estado healthy' },
]

// Filas reales de reports/pc4/escalamiento_cluster*.csv (30 épocas, 1.199.305 filas).
export const escalamiento: FilaEscalamiento[] = [
  { nodos: 1, nucleos_por_nodo: 'todos', segundos: 0.7772, speedup: 1, perdida_final: 0.214779382251 },
  { nodos: 2, nucleos_por_nodo: 'todos', segundos: 0.7146, speedup: 1.088, perdida_final: 0.214779382251 },
  { nodos: 4, nucleos_por_nodo: 'todos', segundos: 0.7, speedup: 1.11, perdida_final: 0.214779382251 },
  { nodos: 1, nucleos_por_nodo: '1', segundos: 5.3599, speedup: 1, perdida_final: 0.214779382251 },
  { nodos: 2, nucleos_por_nodo: '1', segundos: 2.7498, speedup: 1.949, perdida_final: 0.214779382251 },
  { nodos: 4, nucleos_por_nodo: '1', segundos: 1.4751, speedup: 3.634, perdida_final: 0.214779382251 },
]
