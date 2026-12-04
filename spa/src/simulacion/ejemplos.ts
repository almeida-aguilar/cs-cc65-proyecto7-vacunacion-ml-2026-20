// Respuestas de ejemplo tomadas del contrato TB2 y de las pantallas de Figma.
// Solo se usan en modo simulado; no son resultados reales.

import type {
  DatosMetricasWs,
  Ejecucion,
  FilaEscalamiento,
  Metrica,
  MetricasEvaluacion,
  RegistroLog,
  RespuestaCatalogos,
  RespuestaMetricas,
  RespuestaPrediccionLote,
  RespuestaPrediccionPersona,
  RespuestaSalud,
  RespuestaTerritorios,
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

export const catalogos: RespuestaCatalogos = {
  departamentos: [
    {
      nombre: 'LORETO',
      etiqueta: 'Loreto',
      provincias: [
        {
          nombre: 'DATEM DEL MARANON',
          etiqueta: 'Datem del Marañón',
          zona_rural: true,
          pct_rural: 0.71,
          distritos: [{ nombre: 'CAHUAPANAS', etiqueta: 'Cahuapanas' }],
        },
      ],
    },
  ],
  fabricantes: ['PFIZER', 'SINOPHARM', 'ASTRAZENECA', 'MODERNA', 'DESCONOCIDO', 'OTRO'],
  sexos: ['FEMENINO', 'MASCULINO'],
  fecha_inicio_campana: '2021-02-09',
  fecha_corte: '2025-11-30',
}

export const prediccionPersona: RespuestaPrediccionPersona = {
  probabilidad: 0.67,
  clase: 1,
  umbral: 0.48,
  latencia_ms: 1.06,
  origen: 'calculo',
  ejecucion_id: 'ej-1130',
  persona: {
    edad: 34,
    sexo: 'FEMENINO',
    departamento: 'LORETO',
    provincia: 'DATEM DEL MARANON',
    distrito: 'CAHUAPANAS',
    zona_rural: true,
    fabricante: 'SINOPHARM',
    fecha_primera_dosis: '2021-09-14',
    grupo_etario: '30-39',
  },
  factores: [{ variable: 'te_distrito', etiqueta: 'Tasa histórica del distrito', aporte: 0.81 }],
  contexto: {
    distrito: { tasa: 0.403, personas: 1861, ranking_nacional: 3 },
    provincia: { tasa: 0.197, personas: 38664 },
    departamento: { tasa: 0.129, personas: 412345 },
    nacional: { tasa: 0.0659 },
  },
}

export const prediccionLote: RespuestaPrediccionLote = {
  predicciones: [
    { probabilidad: 0.67, clase: 1, origen: 'calculo' },
    { probabilidad: 0.12, clase: 0, origen: 'cache' },
  ],
  total: 2,
  positivas: 1,
  umbral: 0.48,
  latencia_ms: 0.41,
  ejecucion_id: 'ej-1130',
}

export const resumenImpacto: ResumenImpacto = {
  personas: 30654524,
  desertores: 2020252,
  tasa: 0.0659,
  rural: { personas: 4756338, tasa: 0.0869 },
  urbana: { personas: 25898186, tasa: 0.062 },
  riesgo_relativo: 1.4,
  diferencia_pp: 2.49,
  ic95_pp: [2.46, 2.52],
  modelo_referencia: { auc: 0.878, sensibilidad: 0.814, umbral: 0.48 },
  por_edad_zona: [{ grupo: '0-4', tasa_urbana: 0.573, tasa_rural: 0.505, razon: 0.88 }],
  por_fabricante: [{ fabricante: 'MODERNA', personas: 632, tasa: 0.821 }],
  por_trimestre: [{ trimestre: '2021T1', personas: 123, tasa: 0.005 }],
}

export function territorios(nivel: unknown): RespuestaTerritorios {
  return {
    nivel: nivel === 'departamento' || nivel === 'distrito' ? nivel : 'provincia',
    promedio_nacional: 0.0659,
    items: [
      {
        departamento: 'LORETO',
        provincia: 'LORETO',
        distrito: null,
        etiqueta: 'Loreto',
        personas: 60178,
        desertores: 13164,
        tasa: 0.219,
        zona_rural: true,
        pct_rural: 0.62,
        por_recuperar: 13164,
        prioridad: 'alta',
      },
    ],
  }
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

export const ejecucion: Ejecucion = {
  id: 'ej-20261130-0951',
  estado: 'completada',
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
  evaluacion,
  evaluacion_referencia: evaluacion,
}

export const registros: RegistroLog[] = [
  { fecha: '2026-11-30T09:50:58Z', origen: 'api', mensaje: 'escuchando en :8080' },
  { fecha: '2026-11-30T09:50:58Z', origen: 'api', mensaje: 'nodos: nodo1:9001, nodo2:9001' },
  { fecha: '2026-11-30T09:50:59Z', origen: 'redis', mensaje: 'caché activa (TTL 10 min)' },
]

export const escalamiento: FilaEscalamiento[] = [
  { nodos: 1, nucleos_por_nodo: 'todos', segundos: 0.777, speedup: 1, perdida_final: 0.2147 },
  { nodos: 2, nucleos_por_nodo: 'todos', segundos: 0.715, speedup: 1.09, perdida_final: 0.2147 },
  { nodos: 4, nucleos_por_nodo: 'todos', segundos: 0.7, speedup: 1.11, perdida_final: 0.2147 },
]
