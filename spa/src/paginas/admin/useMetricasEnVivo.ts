// GET /metrics mantenido al día con los eventos `conectado` y `metricas` del
// WebSocket (cada 5 s). Si el socket cae, se conserva el último estado y la
// consulta HTTP se repite cada 10 s hasta que vuelva.

import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { clavesAdmin, useMetricas } from '../../api/consultas.ts'
import type { DatosMetricasWs, EventoWs, RespuestaMetricas } from '../../api/tipos.ts'
import { useEventoWs, useWs } from '../../ws/useWs.ts'

export function useMetricasEnVivo() {
  const { estado } = useWs()
  const clienteConsultas = useQueryClient()
  const consulta = useMetricas(estado !== 'en_vivo')

  const aplicar = useCallback(
    (evento: EventoWs<'metricas'> | EventoWs<'conectado'>) => {
      const { nodos_detalle, ...api }: DatosMetricasWs = evento.datos
      clienteConsultas.setQueryData<RespuestaMetricas>(clavesAdmin.metricas, (anterior) =>
        anterior ? { ...anterior, api, cluster: { ...anterior.cluster, nodos_detalle } } : anterior,
      )
    },
    [clienteConsultas],
  )
  useEventoWs('metricas', aplicar)
  useEventoWs('conectado', aplicar)

  return { consulta, estadoWs: estado }
}
