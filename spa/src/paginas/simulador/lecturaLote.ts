// Lectura de un archivo de lote para POST /predict: CSV numérico (con o sin
// encabezado, separado por «,» o «;») o JSON (`{ "filas": [...], "columnas": [...] }`
// o directamente una lista de filas). Si la última columna es la etiqueta
// `deserto` (como en data/modelo/valid_raw.csv), se descarta.

import type { PeticionPrediccionLote } from '../../api/tipos.ts'

export const MAX_FILAS_LOTE = 1000
const COLUMNA_ETIQUETA = 'deserto'

export class ErrorLecturaLote extends Error {}

function esNumeroValido(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor)
}

function validarFilas(filas: number[][], columnas?: string[]): PeticionPrediccionLote {
  if (filas.length === 0) throw new ErrorLecturaLote('El archivo no tiene filas con datos.')
  if (filas.length > MAX_FILAS_LOTE) {
    throw new ErrorLecturaLote(
      `El archivo tiene ${filas.length} filas y el máximo por envío es ${MAX_FILAS_LOTE}. Divídelo en partes.`,
    )
  }
  const ancho = filas[0]?.length ?? 0
  const distinta = filas.findIndex((fila) => fila.length !== ancho)
  if (distinta >= 0) {
    throw new ErrorLecturaLote(`La fila ${distinta + 1} tiene ${filas[distinta]?.length} valores y la primera tiene ${ancho}.`)
  }
  if (columnas && columnas.length !== ancho) {
    throw new ErrorLecturaLote(`Hay ${columnas.length} nombres de columna pero cada fila tiene ${ancho} valores.`)
  }
  return columnas ? { filas, columnas } : { filas }
}

function quitarEtiqueta(filas: number[][], columnas?: string[]) {
  if (columnas && columnas[columnas.length - 1] === COLUMNA_ETIQUETA) {
    return { filas: filas.map((fila) => fila.slice(0, -1)), columnas: columnas.slice(0, -1) }
  }
  return { filas, columnas }
}

function leerCsv(texto: string): PeticionPrediccionLote {
  const lineas = texto
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((linea) => linea.trim())
    .filter((linea) => linea !== '')
  if (lineas.length === 0) throw new ErrorLecturaLote('El archivo está vacío.')
  const separador = (lineas[0] ?? '').includes(';') ? ';' : ','
  const celdas = lineas.map((linea) => linea.split(separador).map((celda) => celda.trim().replace(/^"|"$/g, '')))

  let columnas: string[] | undefined
  const primera = celdas[0] ?? []
  if (primera.some((celda) => celda === '' || Number.isNaN(Number(celda)))) {
    columnas = primera
    celdas.shift()
  }
  const filas = celdas.map((fila, indice) =>
    fila.map((celda) => {
      const valor = Number(celda)
      if (celda === '' || !Number.isFinite(valor)) {
        throw new ErrorLecturaLote(`Valor no numérico «${celda}» en la fila ${indice + 1}.`)
      }
      return valor
    }),
  )
  const limpio = quitarEtiqueta(filas, columnas)
  return validarFilas(limpio.filas, limpio.columnas)
}

function leerJson(texto: string): PeticionPrediccionLote {
  let valor: unknown
  try {
    valor = JSON.parse(texto)
  } catch {
    throw new ErrorLecturaLote('El archivo JSON no es válido.')
  }
  const objeto = valor !== null && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null
  const filasCrudas = Array.isArray(valor) ? valor : objeto?.filas
  const columnasCrudas = objeto?.columnas
  if (!Array.isArray(filasCrudas)) {
    throw new ErrorLecturaLote('El JSON debe ser una lista de filas o un objeto con el campo «filas».')
  }
  const filas = filasCrudas.map((fila, indice) => {
    if (!Array.isArray(fila) || !fila.every(esNumeroValido)) {
      throw new ErrorLecturaLote(`La fila ${indice + 1} debe ser una lista de números.`)
    }
    return fila
  })
  let columnas: string[] | undefined
  if (columnasCrudas !== undefined) {
    if (!Array.isArray(columnasCrudas) || !columnasCrudas.every((columna) => typeof columna === 'string')) {
      throw new ErrorLecturaLote('«columnas» debe ser una lista de nombres.')
    }
    columnas = columnasCrudas
  }
  const limpio = quitarEtiqueta(filas, columnas)
  return validarFilas(limpio.filas, limpio.columnas)
}

/** Lee el archivo elegido y devuelve el cuerpo de POST /predict. */
export async function leerArchivoLote(archivo: File): Promise<PeticionPrediccionLote> {
  const texto = await archivo.text()
  const esJson = archivo.name.toLowerCase().endsWith('.json') || /^\s*[[{]/.test(texto)
  return esJson ? leerJson(texto) : leerCsv(texto)
}
