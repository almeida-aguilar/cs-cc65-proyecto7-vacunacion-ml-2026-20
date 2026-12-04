// Tipos de las respuestas de la API según el contrato del TB2 (secciones 2 a 6)
// y los structs vigentes de internal/api e internal/almacen. Los nombres de los
// campos se conservan tal cual (español, snake_case).

// ---------- §2 Autenticación ----------

export type Rol = 'analista' | 'admin'

export interface Usuario {
  correo: string
  nombre: string
  rol: Rol
  iniciales: string
}

export interface PeticionLogin {
  correo: string
  contrasena: string
  rol?: Rol
}

export interface RespuestaLogin {
  token: string
  /** Fecha RFC3339 de expiración del JWT. */
  expira: string
  usuario: Usuario
}

export interface RespuestaYo {
  usuario: Usuario
}

/** Cuerpo de error común: `{"error": "..."}`. */
export interface CuerpoError {
  error: string
}

// ---------- /health (heredado de la PC4) ----------

export interface RespuestaSalud {
  estado: string
  modelo_cargado: boolean
  variables: number
  /** Umbral del modelo vigente; vale 0 cuando no hay modelo cargado. */
  umbral: number
  nodos_configurados: number
  entrenando: boolean
  segundos_activo: number
}

// ---------- §3 Catálogos y predicción ----------

export interface Distrito {
  nombre: string
  etiqueta: string
}

export interface Provincia {
  nombre: string
  etiqueta: string
  zona_rural: boolean
  pct_rural: number
  distritos: Distrito[]
}

export interface Departamento {
  nombre: string
  etiqueta: string
  provincias: Provincia[]
}

export type Sexo = 'FEMENINO' | 'MASCULINO'

export interface RespuestaCatalogos {
  departamentos: Departamento[]
  fabricantes: string[]
  sexos: Sexo[]
  fecha_inicio_campana: string
  fecha_corte: string
}

export interface PeticionPersona {
  edad: number
  sexo: Sexo
  departamento: string
  provincia: string
  distrito: string
  fabricante: string
  /** Fecha AAAA-MM-DD. */
  fecha_primera_dosis: string
}

export interface PersonaEvaluada extends PeticionPersona {
  zona_rural: boolean
  grupo_etario: string
}

export interface Factor {
  variable: string
  etiqueta: string
  /** Positivo sube el riesgo; negativo lo baja. */
  aporte: number
}

export interface TasaZona {
  tasa: number
  personas?: number
  ranking_nacional?: number
}

export type OrigenPrediccion = 'calculo' | 'cache' | 'mongo'

export interface RespuestaPrediccionPersona {
  probabilidad: number
  clase: 0 | 1
  umbral: number
  latencia_ms: number
  origen: OrigenPrediccion
  ejecucion_id: string
  persona: PersonaEvaluada
  factores: Factor[]
  contexto: {
    distrito: TasaZona
    provincia: TasaZona
    departamento: TasaZona
    nacional: TasaZona
  }
}

/** `POST /predict` (lote): vectores numéricos ya preparados. */
export interface PeticionPrediccionLote {
  filas: number[][]
  columnas?: string[]
}

export interface PrediccionFila {
  probabilidad: number
  clase: 0 | 1
}

export interface RespuestaPrediccionLote {
  predicciones: (PrediccionFila & { origen: OrigenPrediccion })[]
  total: number
  positivas: number
  umbral: number
  latencia_ms: number
  ejecucion_id?: string
}

// ---------- §4 Impacto social ----------

export interface ResumenImpacto {
  personas: number
  desertores: number
  tasa: number
  rural: { personas: number; tasa: number }
  urbana: { personas: number; tasa: number }
  riesgo_relativo: number
  diferencia_pp: number
  ic95_pp: [number, number]
  modelo_referencia: { auc: number; sensibilidad: number; umbral: number }
  por_edad_zona: { grupo: string; tasa_urbana: number; tasa_rural: number; razon: number }[]
  por_fabricante: { fabricante: string; personas: number; tasa: number }[]
  por_trimestre: { trimestre: string; personas: number; tasa: number }[]
}

export type NivelTerritorio = 'departamento' | 'provincia' | 'distrito'
export type Prioridad = 'alta' | 'media' | 'baja'

export interface ParametrosTerritorios {
  nivel: NivelTerritorio
  departamento?: string
  zona?: 'rural' | 'urbana'
  orden?: 'tasa' | 'por_recuperar'
  limite?: number
  min_personas?: number
}

export interface Territorio {
  departamento: string
  provincia: string | null
  distrito: string | null
  etiqueta: string
  personas: number
  desertores: number
  tasa: number
  zona_rural: boolean
  pct_rural: number
  por_recuperar: number
  prioridad: Prioridad
}

export interface RespuestaTerritorios {
  nivel: NivelTerritorio
  promedio_nacional: number
  items: Territorio[]
}

// ---------- §5 Administración ----------

/** Estados de internal/almacen (EstadoEnCurso, EstadoTerminada, EstadoFallida). */
export type EstadoEjecucion = 'en_curso' | 'terminada' | 'fallida'

export interface ConfiguracionEntrenamiento {
  tasa_aprendizaje: number
  decaimiento: number
  epocas: number
  tamano_lote: number
  l2: number
  peso_clase_positiva: number
  semilla: number
  tolerancia: number
  paciencia: number
  mejora_minima: number
}

export interface Ejecucion {
  id: string
  estado: EstadoEjecucion | string
  configuracion: ConfiguracionEntrenamiento
  nodos: number
  filas_totales: number
  mejor_epoca: number
  segundos: number
  error?: string
  inicio: string
  /** Mientras la ejecución sigue en curso la API envía la fecha cero (0001-01-01T00:00:00Z). */
  fin?: string
}

/** Cuerpo de `POST /train`: hiperparámetros opcionales (0 u omitido = valor por defecto de la API). */
export interface PeticionEntrenamiento {
  epocas?: number
  lote?: number
  tasa?: number
  peso_positivo?: number
  semilla?: number
}

/** Respuesta 202 de `POST /train`. */
export interface RespuestaEntrenamiento {
  id: string
  estado: EstadoEjecucion | string
  nodos: number
}

/** Métricas de evaluación de logreg (logreg.Metricas). */
export interface MetricasEvaluacion {
  matriz: { vp: number; fp: number; vn: number; fn: number }
  n: number
  umbral: number
  exactitud: number
  precision: number
  sensibilidad: number
  especificidad: number
  f1: number
  perdida_log: number
  /** 0 si no se calculó (métricas distribuidas). */
  auc: number
}

export interface Metrica {
  id: string
  ejecucion_id: string
  epoca: number
  perdida: number
  nodos: number
  duracion_ms: number
  validacion?: MetricasEvaluacion
  es_mejor: boolean
  fecha: string
}

export interface RespuestaEjecuciones {
  items: Ejecucion[]
}

export interface RespuestaMetricasEjecucion {
  ejecucion: Ejecucion
  metricas: Metrica[]
}

export interface RegistroLog {
  fecha: string
  origen: string
  mensaje: string
}

export interface RespuestaLogs {
  items: RegistroLog[]
}

export interface FilaEscalamiento {
  nodos: number
  /** «todos» o el número de núcleos por nodo como texto («1»). */
  nucleos_por_nodo: string
  segundos: number
  speedup: number
  perdida_final: number
}

export interface RespuestaEscalamiento {
  items: FilaEscalamiento[]
}

export type EstadoNodo = 'healthy' | 'caido' | 'desconocido'

export interface DetalleNodo {
  id: string
  direccion: string
  estado: EstadoNodo
  filas: number
  cpu_pct: number
  memoria_mb: number
  goroutines: number
  /** null hasta la primera respuesta del nodo. */
  ultimo_latido: string | null
  direccion_estado?: string
  segundos_activo?: number
  /** Motivo del último sondeo fallido (solo si el nodo está caído). */
  error?: string
}

/**
 * Contenido de reports/go/completo_metricas.json (entrenamiento completo del
 * PC3): métricas en la mitad de validación y en la mitad de prueba.
 */
export interface EvaluacionReferencia {
  metricas_validacion: MetricasEvaluacion
  metricas_prueba: MetricasEvaluacion
  umbral: number
  mejor_epoca: number
  filas_train: number
  filas_validacion: number
  filas_prueba: number
  num_variables: number
}

export interface ResumenLatencias {
  muestras: number
  total_predicciones: number
  mediana_ms: number
  p95_ms: number
  maxima_ms: number
  /** Últimas 100 latencias de /predict en ms (contrato §5). */
  serie: number[]
}

export interface InfoApi {
  cache_activa: boolean
  origenes: { calculadas: number; cache: number; mongo: number }
  latencia: ResumenLatencias
  clientes_ws: number
  predicciones_descartadas: number
  goroutines: number
  cpus: number
  memoria_mb: number
  segundos_activo: number
}

export interface RespuestaMetricas {
  modelo: { cargado: boolean; variables: number; umbral: number; ejecucion_id?: string }
  cluster: {
    nodos_configurados: number
    nodos: string[]
    entrenando: boolean
    nodos_detalle: DetalleNodo[]
  }
  api: InfoApi
  ultima_ejecucion: Ejecucion | null
  metricas: Metrica[]
  evaluacion?: MetricasEvaluacion
  /** null si la API no pudo leer el archivo embebido. */
  evaluacion_referencia: EvaluacionReferencia | null
}

/** Telemetría de `GET /estado` de cada nodo. */
export interface EstadoTelemetriaNodo {
  id: string
  filas: number
  cpu_pct: number
  memoria_mb: number
  goroutines: number
  segundos_activo: number
}

// ---------- §6 Eventos de WebSocket ----------

/** `infoAPI` + `nodos_detalle`, enviado en `conectado` y cada 5 s en `metricas`. */
export type DatosMetricasWs = InfoApi & { nodos_detalle: DetalleNodo[] }

export interface DatosPrediccionWs {
  probabilidad: number
  clase: 0 | 1
  umbral: number
  latencia_ms: number
  origen: OrigenPrediccion
  persona?: PersonaEvaluada
}

export interface DatosEventoWs {
  conectado: DatosMetricasWs
  metricas: DatosMetricasWs
  prediccion: DatosPrediccionWs
  prediccion_lote: { total: number; positivas: number; latencia_ms: number; umbral?: number }
  inicio: Ejecucion
  progreso: Metrica
  /** `evaluacion` es la evaluación distribuida en los nodos (auc = 0: no se calcula). */
  fin: { ejecucion: Ejecucion; evaluacion: MetricasEvaluacion }
  error: Ejecucion
  log: { origen: string; mensaje: string }
}

export type TipoEventoWs = keyof DatosEventoWs

export interface EventoWs<T extends TipoEventoWs = TipoEventoWs> {
  tipo: T
  /** Fecha RFC3339. */
  fecha: string
  datos: DatosEventoWs[T]
}
