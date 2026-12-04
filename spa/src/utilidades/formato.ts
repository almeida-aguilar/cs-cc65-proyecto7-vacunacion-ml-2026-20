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

/** Segundos con un decimal (o dos si es menos de 10 s): 1.4 → «1,4 s», 0.777 → «0,78 s». */
export function formatearSegundos(segundos: number): string {
  if (segundos >= 60) {
    const minutos = Math.floor(segundos / 60)
    return `${minutos} min ${formatearEntero(segundos - minutos * 60)} s`
  }
  return `${formatearNumero(segundos, segundos < 10 ? 2 : 1)} s`
}

/** Tiempo transcurrido legible: 3200 ms → «hace 3 s», 125000 → «hace 2 min». */
export function formatearHace(milisegundos: number): string {
  const segundos = Math.max(0, Math.round(milisegundos / 1000))
  if (segundos < 60) return `hace ${segundos} s`
  const minutos = Math.floor(segundos / 60)
  if (minutos < 60) return `hace ${minutos} min`
  const horas = Math.floor(minutos / 60)
  if (horas < 48) return `hace ${horas} h`
  return `hace ${Math.floor(horas / 24)} d`
}

/** Fecha y hora local «30/11/2026 09:51» de una fecha RFC3339. */
export function formatearFechaHora(fecha: string): string {
  const instante = new Date(fecha)
  if (Number.isNaN(instante.getTime())) return '—'
  return instante.toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

/** Megabytes sin decimales a partir de 10 MB: 41.2 → «41 MB», 3.46 → «3,5 MB». */
export function formatearMb(megabytes: number): string {
  return `${formatearNumero(megabytes, megabytes < 10 ? 1 : 0)} MB`
}
