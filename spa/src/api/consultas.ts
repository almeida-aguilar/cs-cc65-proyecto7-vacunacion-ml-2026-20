// Hooks de React Query sobre la API.

import { useMutation, useQueries, useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { capitalizar } from '../utilidades/textos.ts'
import { api } from './servicios.ts'
import type { ParametrosTerritorios } from './tipos.ts'

export const clavesConsulta = {
  salud: ['salud'] as const,
  catalogos: ['catalogos'] as const,
  resumenImpacto: ['impacto', 'resumen'] as const,
  territorios: (parametros: ParametrosTerritorios) => ['impacto', 'territorios', parametros] as const,
}

/** Los agregados de impacto cambian solo al regenerar los datos: se guardan 10 min. */
const VIGENCIA_AGREGADOS_MS = 10 * 60 * 1000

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

/** Departamentos, provincias, distritos, fabricantes y fechas de la campaña. */
export function useCatalogos() {
  return useQuery({
    queryKey: clavesConsulta.catalogos,
    queryFn: api.catalogos,
    staleTime: Infinity,
  })
}

export function useResumenImpacto() {
  return useQuery({
    queryKey: clavesConsulta.resumenImpacto,
    queryFn: api.resumenImpacto,
    staleTime: VIGENCIA_AGREGADOS_MS,
  })
}

export function useTerritorios(parametros: ParametrosTerritorios) {
  return useQuery({
    queryKey: clavesConsulta.territorios(parametros),
    queryFn: () => api.territorios(parametros),
    staleTime: VIGENCIA_AGREGADOS_MS,
    // Al cambiar el filtro se mantiene la tabla anterior mientras llega la nueva.
    placeholderData: (anterior) => anterior,
  })
}

export function usePredecirPersona() {
  return useMutation({ mutationFn: api.predecirPersona })
}

export function usePredecirLote() {
  return useMutation({ mutationFn: api.predecirLote })
}

export interface EtiquetasTerritorio {
  departamento: string
  provincia?: string
  distrito?: string
}

/** Etiquetas legibles de un territorio según el catálogo (o capitalizando si aún no llega). */
export function useEtiquetasTerritorio(): (
  departamento: string,
  provincia?: string | null,
  distrito?: string | null,
) => EtiquetasTerritorio {
  const { data } = useCatalogos()
  return useCallback(
    (departamento, provincia, distrito) => {
      const dep = data?.departamentos.find((d) => d.nombre === departamento)
      const prov = dep?.provincias.find((p) => p.nombre === provincia)
      const dist = prov?.distritos.find((x) => x.nombre === distrito)
      return {
        departamento: dep?.etiqueta ?? capitalizar(departamento),
        provincia: provincia ? (prov?.etiqueta ?? capitalizar(provincia)) : undefined,
        distrito: distrito ? (dist?.etiqueta ?? capitalizar(distrito)) : undefined,
      }
    },
    [data],
  )
}

/** Arma «Loreto · Datem del Marañón» con las etiquetas del catálogo. */
export function useNombreTerritorio(): (departamento: string, provincia?: string | null, distrito?: string | null) => string {
  const etiquetas = useEtiquetasTerritorio()
  return useCallback(
    (departamento, provincia, distrito) => {
      const nombres = etiquetas(departamento, provincia, distrito)
      return [nombres.departamento, nombres.provincia, nombres.distrito].filter(Boolean).join(' · ')
    },
    [etiquetas],
  )
}

// ---------- Administración (#53) ----------

export const clavesAdmin = {
  metricas: ['admin', 'metricas'] as const,
  ejecuciones: (limite: number) => ['admin', 'ejecuciones', limite] as const,
  todasLasEjecuciones: ['admin', 'ejecuciones'] as const,
  metricasEjecucion: (id: string) => ['admin', 'ejecucion', id, 'metricas'] as const,
  logs: ['admin', 'logs'] as const,
  escalamiento: ['admin', 'escalamiento'] as const,
}

/**
 * `GET /metrics`. El evento `metricas` del WebSocket la mantiene al día
 * (ver useMetricasEnVivo); si el socket cae se vuelve a pedir cada 10 s.
 */
export function useMetricas(sinConexionEnVivo = false) {
  return useQuery({
    queryKey: clavesAdmin.metricas,
    queryFn: api.metricas,
    staleTime: 5_000,
    refetchInterval: sinConexionEnVivo ? 10_000 : false,
  })
}

export function useEjecuciones(limite = 20) {
  return useQuery({
    queryKey: clavesAdmin.ejecuciones(limite),
    queryFn: () => api.ejecuciones(limite),
    staleTime: 10_000,
  })
}

/**
 * Ejecución y sus métricas por época. Una ejecución terminada no cambia, así
 * que su respuesta no caduca; una en curso se vuelve a pedir cada
 * `intervaloEnCurso` ms (solo si se pasa, p. ej. cuando el WebSocket cayó).
 */
export function useMetricasEjecucion(id: string | null, intervaloEnCurso: number | false = false) {
  return useQuery({
    queryKey: clavesAdmin.metricasEjecucion(id ?? ''),
    queryFn: () => api.metricasEjecucion(id ?? ''),
    enabled: id !== null,
    staleTime: (consulta) => (consulta.state.data?.ejecucion.estado === 'en_curso' ? 0 : Infinity),
    refetchInterval: (consulta) =>
      consulta.state.data?.ejecucion.estado === 'en_curso' ? intervaloEnCurso : false,
  })
}

/** Métricas de varias ejecuciones a la vez (tabla y comparación de curvas). */
export function useMetricasDeEjecuciones(ids: string[]) {
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: clavesAdmin.metricasEjecucion(id),
      queryFn: () => api.metricasEjecucion(id),
      staleTime: Infinity,
    })),
  })
}

export function useLogs() {
  return useQuery({ queryKey: clavesAdmin.logs, queryFn: () => api.logs(200), staleTime: Infinity })
}

export function useEscalamiento() {
  return useQuery({ queryKey: clavesAdmin.escalamiento, queryFn: api.escalamiento, staleTime: Infinity })
}

export function useEntrenar() {
  return useMutation({ mutationFn: api.entrenar })
}
