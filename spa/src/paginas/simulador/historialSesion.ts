// Historial de las predicciones hechas en el simulador durante la sesión del
// navegador. El contrato no tiene un endpoint de historial por persona, así
// que se guarda en sessionStorage (se borra al cerrar la pestaña). Cada entrada
// lleva el correo del usuario para no mostrarla a otra sesión en la misma pestaña.

import { useSyncExternalStore } from 'react'
import type { PeticionPersona, RespuestaPrediccionPersona } from '../../api/tipos.ts'

const CLAVE = 'vacunarisk.historial-simulador'
export const MAXIMO_HISTORIAL = 20

export interface EntradaHistorial {
  id: string
  correo: string
  /** Fecha RFC3339 de la consulta. */
  fecha: string
  peticion: PeticionPersona
  zona_rural: boolean
  probabilidad: number
  clase: 0 | 1
  umbral: number
  origen: RespuestaPrediccionPersona['origen']
  latencia_ms: number
}

const oyentes = new Set<() => void>()
let entradas: EntradaHistorial[] = leer()

function leer(): EntradaHistorial[] {
  try {
    const texto = sessionStorage.getItem(CLAVE)
    const valor: unknown = texto ? JSON.parse(texto) : []
    return Array.isArray(valor) ? (valor as EntradaHistorial[]) : []
  } catch {
    return []
  }
}

function guardar(nuevas: EntradaHistorial[]): void {
  entradas = nuevas
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(nuevas))
  } catch {
    // Sin almacenamiento disponible: el historial vive solo en memoria.
  }
  oyentes.forEach((oyente) => oyente())
}

export function agregarAlHistorial(
  correo: string,
  peticion: PeticionPersona,
  respuesta: RespuestaPrediccionPersona,
): void {
  const entrada: EntradaHistorial = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    correo,
    fecha: new Date().toISOString(),
    peticion,
    zona_rural: respuesta.persona.zona_rural,
    probabilidad: respuesta.probabilidad,
    clase: respuesta.clase,
    umbral: respuesta.umbral,
    origen: respuesta.origen,
    latencia_ms: respuesta.latencia_ms,
  }
  const propias = entradas.filter((otra) => otra.correo === correo)
  const ajenas = entradas.filter((otra) => otra.correo !== correo)
  guardar([entrada, ...propias].slice(0, MAXIMO_HISTORIAL).concat(ajenas))
}

/** Borra las entradas del usuario indicado. */
export function vaciarHistorial(correo: string): void {
  guardar(entradas.filter((entrada) => entrada.correo !== correo))
}

function suscribir(oyente: () => void): () => void {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

export function useHistorialSesion(): EntradaHistorial[] {
  return useSyncExternalStore(suscribir, () => entradas)
}
