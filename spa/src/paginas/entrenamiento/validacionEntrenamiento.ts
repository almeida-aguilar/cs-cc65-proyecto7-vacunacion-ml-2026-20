// Validación en el cliente de los hiperparámetros que acepta POST /train
// (internal/api/entrenamiento.go: epocas, lote, tasa, peso_positivo, semilla).

import type { PeticionEntrenamiento } from '../../api/tipos.ts'
import { formatearEntero } from '../../utilidades/formato.ts'

export type CampoEntrenamiento = keyof Required<PeticionEntrenamiento>

export type ValoresFormulario = Record<CampoEntrenamiento, string>

/** Valores por defecto de la API (peticionEntrenamiento.valoresPorDefecto). */
export const VALORES_POR_DEFECTO: ValoresFormulario = {
  epocas: '10',
  lote: '1024',
  tasa: '0,1',
  peso_positivo: '12,43',
  semilla: '42',
}

interface Regla {
  etiqueta: string
  entero: boolean
  minimo: number
  maximo: number
  /** El mínimo es exclusivo (> en vez de ≥). */
  minimoExclusivo?: boolean
}

export const REGLAS: Record<CampoEntrenamiento, Regla> = {
  epocas: { etiqueta: 'Épocas', entero: true, minimo: 1, maximo: 500 },
  lote: { etiqueta: 'Tamaño de lote', entero: true, minimo: 1, maximo: 1_000_000 },
  tasa: { etiqueta: 'Tasa de aprendizaje', entero: false, minimo: 0, maximo: 10, minimoExclusivo: true },
  peso_positivo: { etiqueta: 'Peso clase positiva', entero: false, minimo: 0, maximo: 1000, minimoExclusivo: true },
  semilla: { etiqueta: 'Semilla', entero: true, minimo: 1, maximo: 2_147_483_647 },
}

const NUMERO = /^\d+([.,]\d+)?$/

/** Convierte «0,1» o «0.1» en número; null si no es un número válido. */
export function leerNumero(texto: string): number | null {
  const limpio = texto.trim().replace(/\s/g, '')
  if (!NUMERO.test(limpio)) return null
  const valor = Number(limpio.replace(',', '.'))
  return Number.isFinite(valor) ? valor : null
}

function validarCampo(campo: CampoEntrenamiento, texto: string): { valor: number | null; error: string | null } {
  const regla = REGLAS[campo]
  if (texto.trim() === '') return { valor: null, error: 'Ingresa un valor.' }
  const valor = leerNumero(texto)
  if (valor === null) {
    return { valor: null, error: regla.entero ? 'Debe ser un número entero sin signos.' : 'Debe ser un número (usa coma o punto decimal).' }
  }
  if (regla.entero && !Number.isInteger(valor)) return { valor: null, error: 'Debe ser un número entero.' }
  const debajo = regla.minimoExclusivo ? valor <= regla.minimo : valor < regla.minimo
  if (debajo || valor > regla.maximo) {
    const desde = regla.minimoExclusivo ? `mayor que ${regla.minimo}` : `entre ${regla.minimo}`
    const texto = regla.minimoExclusivo
      ? `Debe ser ${desde} y como máximo ${formatearEntero(regla.maximo)}.`
      : `Debe estar ${desde} y ${formatearEntero(regla.maximo)}.`
    return { valor: null, error: texto }
  }
  return { valor, error: null }
}

export interface ResultadoValidacion {
  peticion: Required<PeticionEntrenamiento> | null
  errores: Partial<Record<CampoEntrenamiento, string>>
}

export function validarEntrenamiento(valores: ValoresFormulario): ResultadoValidacion {
  const errores: Partial<Record<CampoEntrenamiento, string>> = {}
  const numeros: Partial<Record<CampoEntrenamiento, number>> = {}
  for (const campo of Object.keys(REGLAS) as CampoEntrenamiento[]) {
    const { valor, error } = validarCampo(campo, valores[campo])
    if (error) errores[campo] = error
    else if (valor !== null) numeros[campo] = valor
  }
  const { epocas, lote, tasa, peso_positivo, semilla } = numeros
  if (
    Object.keys(errores).length > 0 ||
    epocas === undefined ||
    lote === undefined ||
    tasa === undefined ||
    peso_positivo === undefined ||
    semilla === undefined
  ) {
    return { peticion: null, errores }
  }
  return { peticion: { epocas, lote, tasa, peso_positivo, semilla }, errores }
}
