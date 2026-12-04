import { WifiOff } from 'lucide-react'
import { USAR_SIMULACION } from '../api/cliente.ts'
import type { RespuestaMetricas } from '../api/tipos.ts'
import { Esqueleto, MensajeError } from '../componentes/EstadoConsulta.tsx'
import { Kpi } from '../componentes/Kpi.tsx'
import { Pagina } from '../componentes/Pagina.tsx'
import { formatearEntero, formatearHace, formatearMb, formatearMs } from '../utilidades/formato.ts'
import { useAhora } from '../utilidades/useAhora.ts'
import { useMetricasEnVivo } from './admin/useMetricasEnVivo.ts'
import { ControlSimulacion } from './cluster/ControlSimulacion.tsx'
import { Escalamiento } from './cluster/Escalamiento.tsx'
import { LatenciaPredict, LIMITE_LATENCIA_MS } from './cluster/LatenciaPredict.tsx'
import { OrigenPredicciones } from './cluster/OrigenPredicciones.tsx'
import { Registros } from './cluster/Registros.tsx'
import { TablaNodos } from './cluster/TablaNodos.tsx'
import { Topologia } from './cluster/Topologia.tsx'

function Indicadores({ metricas }: { metricas: RespuestaMetricas }) {
  const { api, cluster } = metricas
  const nodos = cluster.nodos_detalle
  const sanos = nodos.filter((nodo) => nodo.estado === 'healthy').length
  const total = Math.max(nodos.length, cluster.nodos_configurados)
  const caidos = nodos.filter((nodo) => nodo.estado === 'caido').length
  const cumple = api.latencia.p95_ms < LIMITE_LATENCIA_MS

  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      <Kpi
        etiqueta="Nodos activos"
        valor={`${sanos} / ${total}`}
        nota={
          total === 0
            ? 'Sin nodos configurados'
            : caidos > 0
              ? `${caidos} ${caidos === 1 ? 'nodo caído' : 'nodos caídos'} · ${cluster.entrenando ? 'entrenando' : 'en espera'}`
              : `healthy según el sondeo de /estado · ${cluster.entrenando ? 'entrenando' : 'en espera'}`
        }
        className={caidos > 0 ? 'border-risk' : undefined}
      />
      <Kpi
        etiqueta="Latencia /predict"
        valor={api.latencia.muestras > 0 ? formatearMs(api.latencia.mediana_ms) : '—'}
        nota={
          api.latencia.muestras > 0
            ? `Mediana · p95 ${formatearMs(api.latencia.p95_ms)} · límite ${LIMITE_LATENCIA_MS} ms ${cumple ? '✓ cumple' : '✗ supera'}`
            : `Sin predicciones todavía · límite ${LIMITE_LATENCIA_MS} ms`
        }
      />
      <Kpi etiqueta="Goroutines" valor={formatearEntero(api.goroutines)} nota="API coordinadora (runtime.NumGoroutine)" />
      <Kpi
        etiqueta="Memoria API"
        valor={formatearMb(api.memoria_mb)}
        nota={`Heap en uso · ${api.cpus} ${api.cpus === 1 ? 'CPU' : 'CPUs'} disponibles`}
      />
    </div>
  )
}

/**
 * /cluster (solo admin): estado del clúster y de la API. Parte de GET /metrics
 * y se actualiza con el evento `metricas` del WebSocket cada 5 s; si el socket
 * cae se sigue mostrando el último estado y se consulta /metrics cada 10 s.
 */
export function Cluster() {
  const { consulta, estadoWs } = useMetricasEnVivo()
  const ahora = useAhora(1000)
  const { data } = consulta

  return (
    <Pagina titulo="Clúster y métricas" subtitulo="Panel de administración · GET /metrics y evento «metricas» cada 5 s por WebSocket">
      {estadoWs !== 'en_vivo' && data && (
        <p role="status" className="mb-5 flex items-start gap-2 rounded-[10px] bg-warn-soft px-4 py-3 text-[13px] text-ink">
          <WifiOff className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
          <span>
            Sin conexión en vivo: se muestra el último estado recibido ({formatearHace(ahora - consulta.dataUpdatedAt)}).
            Reintentamos la conexión automáticamente y, mientras tanto, se consulta /metrics cada 10 s.
          </span>
        </p>
      )}

      {data === undefined ? (
        consulta.isError ? (
          <MensajeError causa={consulta.error} alReintentar={() => void consulta.refetch()} />
        ) : (
          <Esqueleto filas={6} alto="h-16" />
        )
      ) : (
        <>
          {consulta.isError && (
            <MensajeError causa={consulta.error} alReintentar={() => void consulta.refetch()} className="mb-5" />
          )}
          {USAR_SIMULACION && <ControlSimulacion nodos={data.cluster.nodos_detalle} />}
          <Indicadores metricas={data} />
          <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Topologia metricas={data} />
            <OrigenPredicciones api={data.api} />
          </div>
          <div className="mt-5">
            <TablaNodos nodos={data.cluster.nodos_detalle} />
          </div>
        </>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Escalamiento />
        {data && <LatenciaPredict latencia={data.api.latencia} />}
        <div className="lg:col-span-2 xl:col-span-1">
          <Registros />
        </div>
      </div>
    </Pagina>
  )
}
