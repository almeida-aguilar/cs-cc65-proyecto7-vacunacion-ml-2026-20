// Contexto de la sesión del usuario.

import { createContext } from 'react'
import type { Rol, Usuario } from '../api/tipos.ts'

export type EstadoSesion = 'cargando' | 'autenticado' | 'anonimo'

export interface DatosInicioSesion {
  correo: string
  contrasena: string
  rol: Rol
  recordar: boolean
}

export interface ValorAutenticacion {
  estado: EstadoSesion
  usuario: Usuario | null
  token: string | null
  /** true si la última sesión se cerró por un 401 (token vencido o inválido). */
  sesionExpirada: boolean
  iniciarSesion: (datos: DatosInicioSesion) => Promise<void>
  cerrarSesion: () => void
}

export const ContextoAutenticacion = createContext<ValorAutenticacion | null>(null)
