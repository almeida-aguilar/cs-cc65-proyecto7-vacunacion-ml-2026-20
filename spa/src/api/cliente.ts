// Cliente HTTP de la SPA: todas las llamadas pasan por `pedir`, que antepone
// /api, envía el JWT como Bearer, serializa JSON y convierte los errores del
// contrato ({"error": "..."}) en ErrorApi.

import { borrarToken, obtenerToken } from './almacenToken.ts'
import type { CuerpoError } from './tipos.ts'

export const BASE_API = '/api'

/** true cuando la SPA corre sin backend (VITE_USAR_SIMULACION=1). */
export const USAR_SIMULACION = import.meta.env.VITE_USAR_SIMULACION === '1'

/** Error tipado de la API: código HTTP y mensaje del campo `error`. */
export class ErrorApi extends Error {
  readonly estado: number
  /** Segundos de la cabecera Retry-After (solo en 429). */
  readonly reintentarEn: number | null

  constructor(estado: number, mensaje: string, reintentarEn: number | null = null) {
    super(mensaje)
    this.name = 'ErrorApi'
    this.estado = estado
    this.reintentarEn = reintentarEn
  }
}

export interface OpcionesPedir {
  metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  cuerpo?: unknown
  /** Parámetros de consulta; se omiten los undefined. */
  parametros?: Record<string, string | number | boolean | undefined>
  senal?: AbortSignal
}

/** Respuesta mínima que necesita `pedir` (la real o la simulada). */
export interface RespuestaCruda {
  status: number
  headers: { get(nombre: string): string | null }
  text(): Promise<string>
}

type ManejadorNoAutorizado = () => void
let alNoAutorizado: ManejadorNoAutorizado | null = null

/** Registra la acción a ejecutar ante cualquier 401 con sesión abierta. */
export function registrarNoAutorizado(manejador: ManejadorNoAutorizado | null): void {
  alNoAutorizado = manejador
}

export function construirRuta(ruta: string, parametros?: OpcionesPedir['parametros']): string {
  const consulta = new URLSearchParams()
  for (const [clave, valor] of Object.entries(parametros ?? {})) {
    if (valor !== undefined) consulta.set(clave, String(valor))
  }
  const texto = consulta.toString()
  return texto ? `${ruta}?${texto}` : ruta
}

async function enviar(ruta: string, opciones: OpcionesPedir, token: string | null): Promise<RespuestaCruda> {
  if (USAR_SIMULACION) {
    const { responderSimulado } = await import('../simulacion/servidorSimulado.ts')
    return responderSimulado(ruta, opciones, token)
  }
  const cabeceras: Record<string, string> = { Accept: 'application/json' }
  if (opciones.cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json'
  if (token) cabeceras.Authorization = `Bearer ${token}`
  try {
    return await fetch(BASE_API + construirRuta(ruta, opciones.parametros), {
      method: opciones.metodo ?? 'GET',
      headers: cabeceras,
      body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
      signal: opciones.senal,
    })
  } catch (causa) {
    if (causa instanceof DOMException && causa.name === 'AbortError') throw causa
    throw new ErrorApi(0, 'No se pudo conectar con la API. Revisa tu conexión.')
  }
}

function mensajePorDefecto(estado: number): string {
  if (estado === 401) return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  if (estado === 403) return 'No tienes permisos para esta acción.'
  if (estado === 429) return 'Demasiadas peticiones. Espera un momento.'
  if (estado === 503) return 'El servicio no está disponible todavía.'
  return `La API respondió con el código ${estado}.`
}

/**
 * Llama a la API y devuelve el JSON tipado. Lanza ErrorApi si la respuesta no
 * es 2xx. Un 401 con token cierra la sesión mediante el manejador registrado.
 */
export async function pedir<T>(ruta: string, opciones: OpcionesPedir = {}): Promise<T> {
  const token = obtenerToken()
  const respuesta = await enviar(ruta, opciones, token)
  const texto = await respuesta.text()
  let cuerpo: unknown = null
  if (texto) {
    try {
      cuerpo = JSON.parse(texto)
    } catch {
      cuerpo = null
    }
  }

  if (respuesta.status >= 200 && respuesta.status < 300) {
    return cuerpo as T
  }

  const mensaje =
    cuerpo !== null && typeof cuerpo === 'object' && typeof (cuerpo as CuerpoError).error === 'string'
      ? (cuerpo as CuerpoError).error
      : mensajePorDefecto(respuesta.status)
  const reintento = Number(respuesta.headers.get('Retry-After'))

  if (respuesta.status === 401 && token) {
    borrarToken()
    alNoAutorizado?.()
  }
  throw new ErrorApi(respuesta.status, mensaje, Number.isFinite(reintento) && reintento > 0 ? reintento : null)
}
