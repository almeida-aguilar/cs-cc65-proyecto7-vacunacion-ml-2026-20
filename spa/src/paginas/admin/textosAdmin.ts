// Textos y variantes de insignia de las pantallas de administración.

import type { VarianteInsignia } from '../../componentes/Insignia.tsx'
import type { DetalleNodo, Ejecucion } from '../../api/tipos.ts'

export function textoEstadoEjecucion(estado: Ejecucion['estado']): string {
  if (estado === 'en_curso') return 'En curso'
  if (estado === 'terminada') return 'Terminada'
  if (estado === 'fallida') return 'Fallida'
  return estado
}

export function varianteEstadoEjecucion(estado: Ejecucion['estado']): VarianteInsignia {
  if (estado === 'en_curso') return 'primaria'
  if (estado === 'terminada') return 'ok'
  if (estado === 'fallida') return 'riesgo'
  return 'neutra'
}

export const TEXTO_ESTADO_NODO: Record<DetalleNodo['estado'], string> = {
  healthy: 'Activo (healthy)',
  caido: 'Caído',
  desconocido: 'Desconocido',
}

export const TEXTO_CORTO_ESTADO_NODO: Record<DetalleNodo['estado'], string> = {
  healthy: 'healthy',
  caido: 'caído',
  desconocido: 'sin datos',
}

export const VARIANTE_ESTADO_NODO: Record<DetalleNodo['estado'], VarianteInsignia> = {
  healthy: 'ok',
  caido: 'riesgo',
  desconocido: 'neutra',
}

/** La API envía la fecha cero en `fin` mientras la ejecución sigue en curso. */
export function fechaValida(fecha: string | null | undefined): fecha is string {
  return Boolean(fecha) && !fecha?.startsWith('0001-')
}

/** Paleta de series para comparar curvas; los guiones las distinguen sin color. */
export const PALETA_SERIES: { trazo: string; relleno: string; guiones?: string }[] = [
  { trazo: 'stroke-primary', relleno: 'bg-primary' },
  { trazo: 'stroke-rural', relleno: 'bg-rural', guiones: '7 4' },
  { trazo: 'stroke-urbana', relleno: 'bg-urbana', guiones: '2 4' },
  { trazo: 'stroke-warn', relleno: 'bg-warn', guiones: '10 4 2 4' },
  { trazo: 'stroke-risk', relleno: 'bg-risk', guiones: '4 2' },
  { trazo: 'stroke-ink', relleno: 'bg-ink', guiones: '1 3' },
]
