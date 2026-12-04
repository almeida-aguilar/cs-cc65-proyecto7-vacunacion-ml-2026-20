// Estado de la ejecución que se sigue en /entrenamiento. Combina lo recuperado
// por HTTP (GET /ejecuciones/{id}/metricas, al abrir o recargar la pantalla)
// con lo recibido por WebSocket (inicio, progreso, fin, error), sin duplicar
// épocas aunque lleguen por los dos caminos.

import { ErrorApi } from '../../api/cliente.ts'
import type { Ejecucion, Metrica, MetricasEvaluacion } from '../../api/tipos.ts'
import { textoError } from '../../utilidades/errores.ts'

export interface Seguimiento {
  id: string
  /** Última versión de la ejecución recibida por WebSocket (null si aún no llegó). */
  ejecucion: Ejecucion | null
  metricas: Metrica[]
  /** Evaluación del evento `fin`. */
  evaluacion: MetricasEvaluacion | null
  /** Épocas pedidas en el formulario, hasta que llegue la configuración real. */
  epocasSolicitadas: number | null
}

export function seguimientoVacio(id: string, epocasSolicitadas: number | null = null): Seguimiento {
  return { id, ejecucion: null, metricas: [], evaluacion: null, epocasSolicitadas }
}

/** Une métricas por número de época (la más reciente gana) y las ordena. */
export function combinarMetricas(...listas: Metrica[][]): Metrica[] {
  const porEpoca = new Map<number, Metrica>()
  for (const lista of listas) for (const metrica of lista) porEpoca.set(metrica.epoca, metrica)
  return [...porEpoca.values()].sort((a, b) => a.epoca - b.epoca)
}

/**
 * Elige la versión más avanzada de una ejecución: una terminada o fallida
 * siempre gana a una «en curso» (p. ej. si se perdió el evento `fin`).
 */
export function elegirEjecucion(enVivo: Ejecucion | null, recuperada: Ejecucion | null): Ejecucion | null {
  if (enVivo && enVivo.estado !== 'en_curso') return enVivo
  if (recuperada && recuperada.estado !== 'en_curso') return recuperada
  return enVivo ?? recuperada
}

/** Última métrica marcada como mejor época (o null). */
export function mejorMetrica(metricas: Metrica[]): Metrica | null {
  for (let indice = metricas.length - 1; indice >= 0; indice -= 1) {
    const metrica = metricas[indice]
    if (metrica?.es_mejor) return metrica
  }
  return null
}

/** AUC de validación disponible más reciente (la API distribuida no la calcula por época). */
export function aucValidacion(metricas: Metrica[]): number | null {
  const mejor = mejorMetrica(metricas)
  if (mejor?.validacion && mejor.validacion.auc > 0) return mejor.validacion.auc
  for (let indice = metricas.length - 1; indice >= 0; indice -= 1) {
    const auc = metricas[indice]?.validacion?.auc
    if (auc !== undefined && auc > 0) return auc
  }
  return null
}

/** Mensaje para cada respuesta de error de POST /train. */
export function mensajeErrorEntrenamiento(causa: unknown): string {
  if (!(causa instanceof ErrorApi)) return textoError(causa)
  switch (causa.estado) {
    case 409:
      return 'Ya hay un entrenamiento en curso. La API solo permite uno a la vez: espera a que termine (su progreso se sigue mostrando aquí).'
    case 400:
      return `La API rechazó los hiperparámetros: ${causa.message}.`
    case 401:
      return 'Tu sesión expiró. Vuelve a iniciar sesión para entrenar.'
    case 403:
      return 'Tu usuario no tiene permiso para entrenar: se requiere el rol administrador.'
    case 503:
      return `No se puede entrenar ahora: ${causa.message}.`
    default:
      return textoError(causa)
  }
}
