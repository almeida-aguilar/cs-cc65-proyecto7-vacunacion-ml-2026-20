// Exporta a CSV exactamente las filas visibles en Prioridades: una tabla con
// la columna «seccion» para distinguir provincias, distritos y departamentos.

import type { EtiquetasTerritorio } from '../../api/consultas.ts'
import type { RespuestaTerritorios, Territorio } from '../../api/tipos.ts'
import { descargarCsv, fechaArchivo, type ValorCsv } from '../../utilidades/csv.ts'
import { compararConPromedio, masRurales, TEXTO_COMPARACION } from './criterios.ts'

const ENCABEZADOS = [
  'seccion',
  'posicion',
  'departamento',
  'provincia',
  'distrito',
  'personas',
  'desertores',
  'tasa',
  'pct_rural',
  'zona_rural',
  'por_recuperar',
  'prioridad',
  'vs_promedio_nacional',
]

type Etiquetador = (departamento: string, provincia?: string | null, distrito?: string | null) => EtiquetasTerritorio

interface DatosExportacion {
  provincias?: RespuestaTerritorios
  distritos?: RespuestaTerritorios
  departamentos?: RespuestaTerritorios
}

function filas(seccion: string, items: Territorio[], promedio: number, etiquetas: Etiquetador): ValorCsv[][] {
  return items.map((item, indice) => {
    const nombres = etiquetas(item.departamento, item.provincia, item.distrito)
    return [
      seccion,
      indice + 1,
      nombres.departamento,
      nombres.provincia ?? '',
      nombres.distrito ?? '',
      item.personas,
      item.desertores,
      item.tasa,
      item.pct_rural,
      item.zona_rural ? 'rural' : 'urbana',
      item.por_recuperar,
      item.prioridad,
      TEXTO_COMPARACION[compararConPromedio(item.tasa, promedio)].toLowerCase(),
    ]
  })
}

/** Cuenta las filas que se exportarían (para deshabilitar el botón si no hay nada). */
export function filasExportables({ provincias, distritos, departamentos }: DatosExportacion): number {
  return (
    (provincias?.items.length ?? 0) +
    (distritos?.items.length ?? 0) +
    (departamentos ? masRurales(departamentos.items).length : 0)
  )
}

export function exportarPrioridades(
  { provincias, distritos, departamentos }: DatosExportacion,
  etiquetas: Etiquetador,
  sufijo: string,
): void {
  const contenido: ValorCsv[][] = []
  if (provincias) {
    contenido.push(...filas('provincias_rurales', provincias.items, provincias.promedio_nacional, etiquetas))
  }
  if (distritos) contenido.push(...filas('distritos_mayor_tasa', distritos.items, distritos.promedio_nacional, etiquetas))
  if (departamentos) {
    contenido.push(
      ...filas('departamentos_mas_rurales', masRurales(departamentos.items), departamentos.promedio_nacional, etiquetas),
    )
  }
  descargarCsv(`prioridades_rurales_${sufijo}_${fechaArchivo()}.csv`, ENCABEZADOS, contenido)
}
