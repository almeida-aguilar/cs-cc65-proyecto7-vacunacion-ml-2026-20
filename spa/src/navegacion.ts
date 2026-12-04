// Rutas internas de la SPA (contrato §7) y su lugar en el menú lateral.

import { LayoutGrid, MapPin, Server, SlidersHorizontal, TrendingUp, type LucideIcon } from 'lucide-react'
import type { Rol } from './api/tipos.ts'

export type SeccionMenu = 'modulos' | 'administracion'

export interface EntradaNavegacion {
  ruta: string
  etiqueta: string
  icono: LucideIcon
  seccion: SeccionMenu
  roles: Rol[]
}

const TODOS: Rol[] = ['analista', 'admin']
const SOLO_ADMIN: Rol[] = ['admin']

export const NAVEGACION: EntradaNavegacion[] = [
  { ruta: '/', etiqueta: 'Panel de impacto', icono: LayoutGrid, seccion: 'modulos', roles: TODOS },
  { ruta: '/simulador', etiqueta: 'Simulador de riesgo', icono: SlidersHorizontal, seccion: 'modulos', roles: TODOS },
  { ruta: '/entrenamiento', etiqueta: 'Entrenamiento', icono: TrendingUp, seccion: 'modulos', roles: SOLO_ADMIN },
  { ruta: '/prioridades', etiqueta: 'Prioridades rurales', icono: MapPin, seccion: 'modulos', roles: TODOS },
  { ruta: '/cluster', etiqueta: 'Clúster y métricas', icono: Server, seccion: 'administracion', roles: SOLO_ADMIN },
]

export const TITULOS_SECCION: Record<SeccionMenu, string> = {
  modulos: 'Módulos',
  administracion: 'Administración',
}
