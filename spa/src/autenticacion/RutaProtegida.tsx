import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { Rol } from '../api/tipos.ts'
import { SinPermisos } from '../paginas/SinPermisos.tsx'
import { useAutenticacion } from './useAutenticacion.ts'

/** Exige sesión iniciada; si no la hay, envía a /login recordando el destino. */
export function RutaProtegida({ children }: { children?: ReactNode }) {
  const { estado } = useAutenticacion()
  const ubicacion = useLocation()

  if (estado === 'cargando') {
    return (
      <div role="status" className="flex h-full items-center justify-center bg-bg text-[14px] text-muted">
        Restaurando la sesión…
      </div>
    )
  }
  if (estado === 'anonimo') {
    return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />
  }
  return children ?? <Outlet />
}

/** Muestra «Sin permisos» si el rol del usuario no está entre los permitidos. */
export function RutaConRol({ roles, children }: { roles: Rol[]; children: ReactNode }) {
  const { usuario } = useAutenticacion()
  if (!usuario || !roles.includes(usuario.rol)) return <SinPermisos />
  return children
}
