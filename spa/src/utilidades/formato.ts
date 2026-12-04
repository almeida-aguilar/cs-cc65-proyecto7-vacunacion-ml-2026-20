// Formato de números para personal de salud de Perú: punto como separador de
// miles y coma decimal (30.654.524 · 8,69 %), como en las pantallas de Figma.
// Se parte del formato en-US y se intercambian los signos, porque el locale
// es-PE de los navegadores usa coma para los miles y es-ES no agrupa 4 cifras.

const cacheFormatos = new Map<string, Intl.NumberFormat>()

function formatoBase(minimo: number, maximo: number): Intl.NumberFormat {
  const clave = `${minimo}-${maximo}`
  let formato = cacheFormatos.get(clave)
  if (!formato) {
    formato = new Intl.NumberFormat('en-US', { minimumFractionDigits: minimo, maximumFractionDigits: maximo })
    cacheFormatos.set(clave, formato)
  }
  return formato
}

function aPeruano(texto: string): string {
  return texto.replace(/[.,]/g, (signo) => (signo === ',' ? '.' : ','))
}

/** Número con `decimales` fijos: 1234.5 → «1.234,50». */
export function formatearNumero(valor: number, decimales = 0): string {
  return aPeruano(formatoBase(decimales, decimales).format(valor))
}

/** Entero con separador de miles: 30654524 → «30.654.524». */
export function formatearEntero(valor: number): string {
  return formatearNumero(Math.round(valor), 0)
}

/** Proporción como porcentaje: 0.0869 → «8,69 %». */
export function formatearPorcentaje(proporcion: number, decimales = 1): string {
  return `${formatearNumero(proporcion * 100, decimales)} %`
}

/** Probabilidad con dos decimales: 0.671 → «0,67». */
export function formatearProbabilidad(valor: number): string {
  return formatearNumero(valor, 2)
}

/** Millones abreviados: 1431865 → «1,43 M». */
export function formatearMillones(valor: number, decimales = 2): string {
  return `${formatearNumero(valor / 1_000_000, decimales)} M`
}

/** Razón con el signo de multiplicar: 1.4 → «1,40×». */
export function formatearRazon(valor: number): string {
  return `${formatearNumero(valor, 2)}×`
}

/** Milisegundos: 1.06 → «1,06 ms». */
export function formatearMs(valor: number): string {
  return `${formatearNumero(valor, 2)} ms`
}

/** Hora local HH:MM:SS de una fecha RFC3339. */
export function formatearHora(fecha: string): string {
  const instante = new Date(fecha)
  if (Number.isNaN(instante.getTime())) return '—'
  return instante.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}

/** Fecha AAAA-MM-DD → «14/09/2021». */
export function formatearFechaCorta(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-')
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : fecha
}

/** Número ordinal corto en español: 3 → «3.er», 2 → «2.º». */
export function ordinal(valor: number): string {
  if (valor === 1 || valor === 3) return `${valor}.er`
  return `${valor}.º`
}
