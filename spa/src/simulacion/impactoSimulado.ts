// Respuestas simuladas de /catalogos, /impacto/territorios, POST /predict/persona
// y POST /predict (lote) calculadas sobre el extracto real de territorios. La
// probabilidad individual sale de una fórmula logística de juguete: sirve para
// probar la SPA, no reproduce el modelo entrenado.

import type {
  Factor,
  ParametrosTerritorios,
  PeticionPersona,
  PeticionPrediccionLote,
  Prioridad,
  RespuestaCatalogos,
  RespuestaPrediccionLote,
  RespuestaPrediccionPersona,
  RespuestaTerritorios,
  Sexo,
  Territorio,
} from '../api/tipos.ts'
import {
  DEPARTAMENTOS_SIMULADOS,
  PROMEDIO_NACIONAL,
  type DepartamentoSimulado,
  type NodoSimulado,
  type ProvinciaSimulada,
} from './territoriosSimulados.ts'

export const FECHA_INICIO_CAMPANA = '2021-02-09'
export const FECHA_CORTE = '2025-11-30'
const FABRICANTES = ['PFIZER', 'SINOPHARM', 'ASTRAZENECA', 'MODERNA', 'DESCONOCIDO', 'OTRO']
const SEXOS: Sexo[] = ['FEMENINO', 'MASCULINO']
const UMBRAL = 0.48
const EJECUCION_ID = 'ej-1130'
const VARIABLES_MODELO = 50
const MAX_FILAS_LOTE = 1000
const LIMITE_POR_DEFECTO = 25
const LIMITE_MAXIMO = 2000
const MIN_PERSONAS_RANKING = 500

/** Error de validación con el mensaje que devolvería la API (400). */
export class ErrorValidacionSimulada extends Error {}

// ---------- /catalogos ----------

export function catalogosSimulados(): RespuestaCatalogos {
  return {
    departamentos: DEPARTAMENTOS_SIMULADOS.map((departamento) => ({
      nombre: departamento.nombre,
      etiqueta: departamento.etiqueta,
      provincias: departamento.provincias.map((provincia) => ({
        nombre: provincia.nombre,
        etiqueta: provincia.etiqueta,
        zona_rural: provincia.zona_rural,
        pct_rural: provincia.pct_rural,
        distritos: provincia.distritos.map(({ nombre, etiqueta }) => ({ nombre, etiqueta })),
      })),
    })),
    fabricantes: FABRICANTES,
    sexos: SEXOS,
    fecha_inicio_campana: FECHA_INICIO_CAMPANA,
    fecha_corte: FECHA_CORTE,
  }
}

// ---------- /impacto/territorios ----------

function prioridad(porRecuperar: number): Prioridad {
  if (porRecuperar >= 7000) return 'alta'
  if (porRecuperar >= 1500) return 'media'
  return 'baja'
}

function aTerritorio(nodo: NodoSimulado, departamento: string, provincia: string | null, distrito: string | null): Territorio {
  return {
    departamento,
    provincia,
    distrito,
    etiqueta: nodo.etiqueta,
    personas: nodo.personas,
    desertores: nodo.desertores,
    tasa: nodo.tasa,
    zona_rural: nodo.zona_rural,
    pct_rural: nodo.pct_rural,
    por_recuperar: nodo.desertores,
    prioridad: prioridad(nodo.desertores),
  }
}

function texto(valor: unknown): string | undefined {
  return typeof valor === 'string' && valor !== '' ? valor : undefined
}

function entero(valor: unknown, porDefecto: number): number {
  const numero = Number(valor)
  return valor === undefined || !Number.isFinite(numero) ? porDefecto : Math.trunc(numero)
}

/** Aplica los parámetros del contrato §4 sobre el extracto. */
export function territoriosSimulados(parametros: Record<string, unknown>): RespuestaTerritorios {
  const nivel = parametros.nivel
  if (nivel !== 'departamento' && nivel !== 'provincia' && nivel !== 'distrito') {
    throw new ErrorValidacionSimulada('«nivel» debe ser departamento, provincia o distrito')
  }
  const filtroDepartamento = texto(parametros.departamento)
  const zona = texto(parametros.zona) as ParametrosTerritorios['zona']
  const orden = (texto(parametros.orden) ?? 'tasa') as NonNullable<ParametrosTerritorios['orden']>
  const limite = entero(parametros.limite, LIMITE_POR_DEFECTO)
  const minPersonas = entero(parametros.min_personas, 0)
  if (zona && zona !== 'rural' && zona !== 'urbana') throw new ErrorValidacionSimulada('«zona» debe ser rural o urbana')
  if (orden !== 'tasa' && orden !== 'por_recuperar') {
    throw new ErrorValidacionSimulada('«orden» debe ser tasa o por_recuperar')
  }
  if (limite < 1 || limite > LIMITE_MAXIMO) {
    throw new ErrorValidacionSimulada(`«limite» debe estar entre 1 y ${LIMITE_MAXIMO}`)
  }

  const departamentos = DEPARTAMENTOS_SIMULADOS.filter((d) => !filtroDepartamento || d.nombre === filtroDepartamento)
  if (filtroDepartamento && departamentos.length === 0) {
    throw new ErrorValidacionSimulada(`departamento desconocido: ${filtroDepartamento}`)
  }

  let items: Territorio[]
  if (nivel === 'departamento') {
    items = departamentos.map((d) => aTerritorio(d, d.nombre, null, null))
  } else if (nivel === 'provincia') {
    items = departamentos.flatMap((d) => d.provincias.map((p) => aTerritorio(p, d.nombre, p.nombre, null)))
  } else {
    items = departamentos.flatMap((d) =>
      d.provincias.flatMap((p) => p.distritos.map((x) => aTerritorio(x, d.nombre, p.nombre, x.nombre))),
    )
  }

  items = items
    .filter((item) => item.personas >= minPersonas)
    .filter((item) => !zona || item.zona_rural === (zona === 'rural'))
    .sort((a, b) => b[orden] - a[orden])
    .slice(0, limite)

  return { nivel, promedio_nacional: PROMEDIO_NACIONAL, items }
}

// ---------- POST /predict/persona ----------

interface Ubicacion {
  departamento: DepartamentoSimulado
  provincia: ProvinciaSimulada
  distrito: NodoSimulado
}

function ubicar(peticion: PeticionPersona): Ubicacion {
  const departamento = DEPARTAMENTOS_SIMULADOS.find((d) => d.nombre === peticion.departamento)
  if (!departamento) throw new ErrorValidacionSimulada(`departamento desconocido: ${peticion.departamento}`)
  const provincia = departamento.provincias.find((p) => p.nombre === peticion.provincia)
  if (!provincia) {
    throw new ErrorValidacionSimulada(`la provincia ${peticion.provincia} no pertenece a ${peticion.departamento}`)
  }
  const distrito = provincia.distritos.find((x) => x.nombre === peticion.distrito)
  if (!distrito) throw new ErrorValidacionSimulada(`el distrito ${peticion.distrito} no pertenece a ${peticion.provincia}`)
  return { departamento, provincia, distrito }
}

function validarPersona(peticion: PeticionPersona): Ubicacion {
  if (typeof peticion.edad !== 'number' || !Number.isFinite(peticion.edad) || peticion.edad < 0 || peticion.edad > 110) {
    throw new ErrorValidacionSimulada('la edad debe estar entre 0 y 110 años')
  }
  if (!SEXOS.includes(peticion.sexo)) throw new ErrorValidacionSimulada('sexo inválido: usa FEMENINO o MASCULINO')
  if (!FABRICANTES.includes(peticion.fabricante)) {
    throw new ErrorValidacionSimulada(`fabricante inválido: ${peticion.fabricante}`)
  }
  const fecha = peticion.fecha_primera_dosis
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) {
    throw new ErrorValidacionSimulada('fecha_primera_dosis debe tener el formato AAAA-MM-DD')
  }
  if (fecha < FECHA_INICIO_CAMPANA || fecha > FECHA_CORTE) {
    throw new ErrorValidacionSimulada(`la fecha de la 1.ª dosis debe estar entre ${FECHA_INICIO_CAMPANA} y ${FECHA_CORTE}`)
  }
  return ubicar(peticion)
}

const GRUPOS_EDAD: { grupo: string; hasta: number; aporte: number }[] = [
  { grupo: '0-4', hasta: 5, aporte: 1.2 },
  { grupo: '5-11', hasta: 12, aporte: 0.6 },
  { grupo: '12-17', hasta: 18, aporte: 0.1 },
  { grupo: '18-29', hasta: 30, aporte: 0 },
  { grupo: '30-39', hasta: 40, aporte: -0.15 },
  { grupo: '40-49', hasta: 50, aporte: -0.3 },
  { grupo: '50-59', hasta: 60, aporte: -0.4 },
  { grupo: '60-69', hasta: 70, aporte: -0.45 },
  { grupo: '70+', hasta: 111, aporte: -0.4 },
]

const APORTE_FABRICANTE: Record<string, number> = {
  PFIZER: -0.1,
  SINOPHARM: -0.2,
  ASTRAZENECA: -0.25,
  MODERNA: 1.5,
  DESCONOCIDO: 0.9,
  OTRO: 0,
}

const NOMBRE_FABRICANTE: Record<string, string> = {
  PFIZER: 'Pfizer',
  SINOPHARM: 'Sinopharm',
  ASTRAZENECA: 'AstraZeneca',
  MODERNA: 'Moderna',
  DESCONOCIDO: 'no registrado',
  OTRO: 'otro',
}

const INTERCEPTO = -0.6
const DIAS_CAMPANA = (Date.parse(FECHA_CORTE) - Date.parse(FECHA_INICIO_CAMPANA)) / 86_400_000

const logit = (p: number) => Math.log(p / (1 - p))
const sigmoide = (z: number) => 1 / (1 + Math.exp(-z))
const redondear = (valor: number, decimales: number) => Math.round(valor * 10 ** decimales) / 10 ** decimales

const GRUPO_MAYOR = { grupo: '70+', hasta: 111, aporte: -0.4 }

function grupoEtario(edad: number) {
  return GRUPOS_EDAD.find((grupo) => edad < grupo.hasta) ?? GRUPO_MAYOR
}

function rankingDistrito(distrito: NodoSimulado): number | undefined {
  if (distrito.personas < MIN_PERSONAS_RANKING) return undefined
  const mayores = DEPARTAMENTOS_SIMULADOS.flatMap((d) => d.provincias.flatMap((p) => p.distritos)).filter(
    (otro) => otro.personas >= MIN_PERSONAS_RANKING && otro.tasa > distrito.tasa,
  )
  return mayores.length + 1
}

const consultasPrevias = new Set<string>()

export function predecirPersonaSimulada(peticion: PeticionPersona): RespuestaPrediccionPersona {
  const inicio = performance.now()
  const { departamento, provincia, distrito } = validarPersona(peticion)
  const grupo = grupoEtario(peticion.edad)
  const nacional = logit(PROMEDIO_NACIONAL)
  const dias = (Date.parse(peticion.fecha_primera_dosis) - Date.parse(FECHA_INICIO_CAMPANA)) / 86_400_000

  const factores: Factor[] = [
    {
      variable: 'te_distrito',
      etiqueta: 'Tasa histórica del distrito',
      aporte: 0.6 * (logit(Math.max(distrito.tasa, 0.001)) - nacional),
    },
    {
      variable: 'te_provincia',
      etiqueta: 'Tasa histórica de la provincia',
      aporte: 0.3 * (logit(Math.max(provincia.tasa, 0.001)) - nacional),
    },
    {
      variable: 'zona_rural',
      etiqueta: provincia.zona_rural ? 'Vive en zona rural' : 'Vive en zona urbana',
      aporte: provincia.zona_rural ? 0.25 : -0.1,
    },
    { variable: `ge_${grupo.grupo}`, etiqueta: `Grupo de edad ${grupo.grupo} años`, aporte: grupo.aporte },
    {
      variable: `fab_${peticion.fabricante}`,
      etiqueta: `Fabricante de la 1.ª dosis: ${NOMBRE_FABRICANTE[peticion.fabricante] ?? peticion.fabricante}`,
      aporte: APORTE_FABRICANTE[peticion.fabricante] ?? 0,
    },
    {
      variable: 'dias_desde_inicio',
      etiqueta: 'Fecha de la 1.ª dosis en la campaña',
      aporte: 1.6 * (dias / DIAS_CAMPANA) - 0.5,
    },
    {
      variable: 'sexo_masculino',
      etiqueta: peticion.sexo === 'MASCULINO' ? 'Sexo masculino' : 'Sexo femenino',
      aporte: peticion.sexo === 'MASCULINO' ? 0.08 : -0.02,
    },
  ]
  const z = INTERCEPTO + factores.reduce((suma, factor) => suma + factor.aporte, 0)
  const probabilidad = redondear(sigmoide(z), 4)

  const clave = JSON.stringify(peticion)
  const origen = consultasPrevias.has(clave) ? 'cache' : 'calculo'
  consultasPrevias.add(clave)

  return {
    probabilidad,
    clase: probabilidad >= UMBRAL ? 1 : 0,
    umbral: UMBRAL,
    latencia_ms: redondear(origen === 'cache' ? 0.3 + Math.random() * 0.2 : 0.9 + (performance.now() - inicio) + Math.random() * 0.4, 2),
    origen,
    ejecucion_id: EJECUCION_ID,
    persona: { ...peticion, zona_rural: provincia.zona_rural, grupo_etario: grupo.grupo },
    factores: factores
      .sort((a, b) => Math.abs(b.aporte) - Math.abs(a.aporte))
      .slice(0, 5)
      .map((factor) => ({ ...factor, aporte: redondear(factor.aporte, 2) })),
    contexto: {
      distrito: { tasa: distrito.tasa, personas: distrito.personas, ranking_nacional: rankingDistrito(distrito) },
      provincia: { tasa: provincia.tasa, personas: provincia.personas },
      departamento: { tasa: departamento.tasa, personas: departamento.personas },
      nacional: { tasa: PROMEDIO_NACIONAL },
    },
  }
}

// ---------- POST /predict (lote) ----------

export function predecirLoteSimulado(peticion: PeticionPrediccionLote): RespuestaPrediccionLote {
  const filas = peticion.filas
  if (!Array.isArray(filas) || filas.length === 0) throw new ErrorValidacionSimulada('"filas" está vacío')
  if (filas.length > MAX_FILAS_LOTE) {
    throw new ErrorValidacionSimulada(
      `"filas" tiene ${filas.length} filas y el máximo por petición es ${MAX_FILAS_LOTE}`,
    )
  }
  filas.forEach((fila, indice) => {
    if (fila.length !== VARIABLES_MODELO) {
      throw new ErrorValidacionSimulada(
        `la fila ${indice + 1} tiene ${fila.length} variables, se esperaban ${VARIABLES_MODELO}`,
      )
    }
  })
  const predicciones = filas.map((fila) => {
    // te_distrito (índice 3) domina, como en el modelo real.
    const tasaDistrito = Math.min(Math.max(fila[3] ?? PROMEDIO_NACIONAL, 0.001), 0.999)
    const probabilidad = redondear(sigmoide(INTERCEPTO + 0.9 * (logit(tasaDistrito) - logit(PROMEDIO_NACIONAL))), 4)
    return { probabilidad, clase: probabilidad >= UMBRAL ? (1 as const) : (0 as const), origen: 'calculo' as const }
  })
  return {
    predicciones,
    total: predicciones.length,
    positivas: predicciones.filter((prediccion) => prediccion.clase === 1).length,
    umbral: UMBRAL,
    latencia_ms: redondear(0.2 + filas.length * 0.007, 2),
    ejecucion_id: EJECUCION_ID,
  }
}

// ---------- Personas al azar para el WebSocket ----------

function elegir<T>(lista: T[]): T {
  const elegido = lista[Math.floor(Math.random() * lista.length)]
  if (elegido === undefined) throw new Error('lista vacía en la simulación')
  return elegido
}

/** Persona válida al azar, ponderando los fabricantes como en el registro. */
export function personaAleatoria(): PeticionPersona {
  const departamento = elegir(DEPARTAMENTOS_SIMULADOS.filter((d) => d.provincias.length > 0))
  const provincia = elegir(departamento.provincias.filter((p) => p.distritos.length > 0))
  const distrito = elegir(provincia.distritos)
  const sorteo = Math.random()
  const fabricante = sorteo < 0.38 ? 'PFIZER' : sorteo < 0.67 ? 'SINOPHARM' : sorteo < 0.72 ? 'ASTRAZENECA' : 'DESCONOCIDO'
  const dias = Math.floor(Math.random() ** 4 * DIAS_CAMPANA)
  const fecha = new Date(Date.parse(FECHA_INICIO_CAMPANA) + dias * 86_400_000).toISOString().slice(0, 10)
  return {
    edad: Math.floor(Math.random() * 85),
    sexo: elegir(SEXOS),
    departamento: departamento.nombre,
    provincia: provincia.nombre,
    distrito: distrito.nombre,
    fabricante,
    fecha_primera_dosis: fecha,
  }
}
