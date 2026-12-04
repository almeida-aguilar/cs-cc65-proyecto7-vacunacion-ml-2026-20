// Exportación a CSV: separador «,», fin de línea CRLF y BOM UTF-8 para que
// Excel reconozca las tildes. Los números van con punto decimal (formato de
// máquina) para que se puedan volver a procesar sin ambigüedad.

export type ValorCsv = string | number | boolean | null | undefined

const BOM = '\uFEFF'

function escaparCelda(valor: ValorCsv): string {
  if (valor === null || valor === undefined) return ''
  const texto = String(valor)
  return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

/** Arma el texto CSV (sin BOM) a partir de encabezados y filas. */
export function construirCsv(encabezados: string[], filas: ValorCsv[][]): string {
  return [encabezados, ...filas].map((fila) => fila.map(escaparCelda).join(',')).join('\r\n') + '\r\n'
}

/** Descarga el CSV en el navegador con BOM UTF-8. */
export function descargarCsv(nombreArchivo: string, encabezados: string[], filas: ValorCsv[][]): void {
  const blob = new Blob([BOM + construirCsv(encabezados, filas)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombreArchivo
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Fecha local AAAA-MM-DD para nombres de archivo. */
export function fechaArchivo(fecha = new Date()): string {
  const dos = (valor: number) => String(valor).padStart(2, '0')
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`
}
