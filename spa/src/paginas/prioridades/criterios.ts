// Criterios compartidos por las tablas de Prioridades y su exportación a CSV.

import type { Prioridad, Territorio } from '../../api/tipos.ts'

/** Mínimo de personas para que la tasa de un distrito sea estable (contrato §7). */
export const MIN_PERSONAS_DISTRITO = 500
export const DEPARTAMENTOS_MAS_RURALES = 7

/** Diferencia (en proporción) desde la que una tasa deja de estar «cerca del promedio». */
const MARGEN_PROMEDIO = 0.015

export type ComparacionPromedio = 'sobre' | 'cerca' | 'bajo'

export function compararConPromedio(tasa: number, promedio: number): ComparacionPromedio {
  if (tasa > promedio + MARGEN_PROMEDIO) return 'sobre'
  if (tasa < promedio - MARGEN_PROMEDIO) return 'bajo'
  return 'cerca'
}

export const TEXTO_COMPARACION: Record<ComparacionPromedio, string> = {
  sobre: 'Sobre el promedio',
  cerca: 'Cerca del promedio',
  bajo: 'Bajo el promedio',
}

export const VARIANTE_COMPARACION = {
  sobre: 'riesgo',
  cerca: 'neutra',
  bajo: 'ok',
} as const satisfies Record<ComparacionPromedio, string>

export const TEXTO_PRIORIDAD: Record<Prioridad, string> = { alta: 'Alta', media: 'Media', baja: 'Baja' }

export const VARIANTE_PRIORIDAD = {
  alta: 'riesgo',
  media: 'alerta',
  baja: 'neutra',
} as const satisfies Record<Prioridad, string>

/** Departamentos ordenados por proporción de población rural (el contrato no tiene ese orden). */
export function masRurales(departamentos: Territorio[]): Territorio[] {
  return [...departamentos].sort((a, b) => b.pct_rural - a.pct_rural).slice(0, DEPARTAMENTOS_MAS_RURALES)
}

/** Departamento con más personas por recuperar entre las provincias listadas (con al menos `minimo`). */
export function grupoPrincipal(provincias: Territorio[], minimo = 2) {
  const porDepartamento = new Map<string, Territorio[]>()
  for (const provincia of provincias) {
    porDepartamento.set(provincia.departamento, [...(porDepartamento.get(provincia.departamento) ?? []), provincia])
  }
  let mejor: { departamento: string; provincias: Territorio[]; total: number } | null = null
  for (const [departamento, lista] of porDepartamento) {
    const total = lista.reduce((suma, provincia) => suma + provincia.por_recuperar, 0)
    if (lista.length >= minimo && (!mejor || total > mejor.total)) mejor = { departamento, provincias: lista, total }
  }
  return mejor
}

/** Redondea a la centena para hablar de cifras aproximadas («unas 22.400»). */
export function aCentenas(valor: number): number {
  return Math.round(valor / 100) * 100
}
