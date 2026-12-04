import { useContext } from 'react'
import type { Rol } from '../api/tipos.ts'
import { ContextoAutenticacion, type ValorAutenticacion } from './contextoAutenticacion.ts'

/** Sesión actual y acciones de inicio y cierre. */
export function useAutenticacion(): ValorAutenticacion {
  const valor = useContext(ContextoAutenticacion)
  if (!valor) throw new Error('useAutenticacion debe usarse dentro de <AutenticacionProvider>')
  return valor
}

/** true si el usuario actual tiene alguno de los roles indicados. */
export function useTieneRol(...roles: Rol[]): boolean {
  const { usuario } = useAutenticacion()
  return usuario !== null && roles.includes(usuario.rol)
}
