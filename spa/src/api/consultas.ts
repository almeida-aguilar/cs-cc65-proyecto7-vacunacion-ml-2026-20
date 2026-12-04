// Hooks de React Query sobre la API.

import { useQuery } from '@tanstack/react-query'
import { api } from './servicios.ts'

export const clavesConsulta = {
  salud: ['salud'] as const,
}

/** Estado de la API; de aquí sale el umbral que muestra el Topbar. */
export function useSalud() {
  return useQuery({
    queryKey: clavesConsulta.salud,
    queryFn: api.salud,
    refetchInterval: 30_000,
    staleTime: 15_000,
  })
}

/** Umbral del modelo vigente o null si no hay modelo cargado. */
export function useUmbral(): number | null {
  const { data } = useSalud()
  if (!data?.modelo_cargado) return null
  return data.umbral
}
