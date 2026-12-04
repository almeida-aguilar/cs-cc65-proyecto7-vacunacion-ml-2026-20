// Mensajes de error legibles a partir de ErrorApi.

import { ErrorApi } from '../api/cliente.ts'

/** Texto de error para personal de salud a partir de cualquier causa. */
export function textoError(causa: unknown): string {
  if (causa instanceof ErrorApi) {
    if (causa.estado === 0) return causa.message
    if (causa.estado === 503) return 'El servicio aún no tiene datos ni modelo cargado. Inténtalo en unos minutos.'
    return causa.message.charAt(0).toUpperCase() + causa.message.slice(1)
  }
  return 'Ocurrió un problema inesperado. Inténtalo de nuevo.'
}
