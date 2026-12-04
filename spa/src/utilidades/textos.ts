// Textos legibles para valores normalizados de la API y clasificación del
// riesgo individual según el umbral del modelo.

import type { OrigenPrediccion, Sexo } from '../api/tipos.ts'

export type NivelRiesgo = 'desercion' | 'vigilar' | 'completara'

/**
 * Por debajo del umbral, las probabilidades desde el 75 % del umbral se marcan
 * «Vigilar» (con umbral 0,48: desde 0,36).
 */
export const FRACCION_VIGILAR = 0.75

export function nivelRiesgo(probabilidad: number, umbral: number): NivelRiesgo {
  if (probabilidad >= umbral) return 'desercion'
  if (probabilidad >= umbral * FRACCION_VIGILAR) return 'vigilar'
  return 'completara'
}

export const TEXTO_RIESGO: Record<NivelRiesgo, string> = {
  desercion: 'Probable deserción',
  vigilar: 'Vigilar',
  completara: 'Completará',
}

export const VARIANTE_RIESGO = {
  desercion: 'riesgo',
  vigilar: 'alerta',
  completara: 'ok',
} as const satisfies Record<NivelRiesgo, string>

/** Clase de color de barra para cada nivel. */
export const COLOR_RIESGO: Record<NivelRiesgo, string> = {
  desercion: 'bg-risk',
  vigilar: 'bg-warn',
  completara: 'bg-ok',
}

const FABRICANTES: Record<string, string> = {
  PFIZER: 'Pfizer',
  SINOPHARM: 'Sinopharm',
  ASTRAZENECA: 'AstraZeneca',
  MODERNA: 'Moderna',
  DESCONOCIDO: 'Desconocido',
  OTRO: 'Otro',
}

export function textoFabricante(fabricante: string): string {
  return FABRICANTES[fabricante] ?? capitalizar(fabricante)
}

export function textoSexo(sexo: Sexo): string {
  return sexo === 'FEMENINO' ? 'Femenino' : 'Masculino'
}

export const TEXTO_ORIGEN: Record<OrigenPrediccion, string> = {
  calculo: 'cálculo',
  cache: 'caché',
  mongo: 'MongoDB',
}

export function textoZona(rural: boolean): string {
  return rural ? 'rural' : 'urbana'
}

/** «DATEM DEL MARANON» → «Datem Del Maranon» (solo si no hay etiqueta del catálogo). */
export function capitalizar(texto: string): string {
  return texto.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, separador: string, letra: string) => separador + letra.toUpperCase())
}

/** Explicación del origen de una predicción para el subtítulo del resultado. */
export function textoOrigenDetallado(origen: OrigenPrediccion): string {
  if (origen === 'cache') return 'origen: caché (esta consulta ya se había hecho)'
  if (origen === 'mongo') return 'origen: MongoDB (respaldo de la caché)'
  return 'origen: cálculo (no estaba en la caché Redis)'
}
