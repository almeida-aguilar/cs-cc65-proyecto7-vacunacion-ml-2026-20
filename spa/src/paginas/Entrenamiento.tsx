import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ErrorApi } from '../api/cliente.ts'
import { clavesAdmin, useEjecuciones, useEntrenar, useMetricasEjecucion } from '../api/consultas.ts'
import type { EventoWs, PeticionEntrenamiento, RespuestaMetricas } from '../api/tipos.ts'
import { MensajeError } from '../componentes/EstadoConsulta.tsx'
import { Pagina } from '../componentes/Pagina.tsx'
import { Tarjeta } from '../componentes/Tarjeta.tsx'
import { useEventoWs } from '../ws/useWs.ts'
import { useMetricasEnVivo } from './admin/useMetricasEnVivo.ts'
import { CurvaAprendizaje, TarjetaEjecucion } from './entrenamiento/EjecucionActual.tsx'
import { EvaluacionModelo, type EvaluacionEntrenamiento } from './entrenamiento/EvaluacionModelo.tsx'
import { EventosEnVivo } from './entrenamiento/EventosEnVivo.tsx'
import { FormularioEntrenamiento } from './entrenamiento/FormularioEntrenamiento.tsx'
import { HistorialEjecuciones } from './entrenamiento/HistorialEjecuciones.tsx'
import {
  combinarMetricas,
  elegirEjecucion,
  mensajeErrorEntrenamiento,
  seguimientoVacio,
  type Seguimiento,
} from './entrenamiento/seguimiento.ts'

const EJECUCIONES_LISTADAS = 10
/** Si el WebSocket cae durante un entrenamiento, el progreso se pide por HTTP con este intervalo. */
const SONDEO_SIN_WS_MS = 5000

/**
 * /entrenamiento (solo admin). La ejecución que se muestra es la seguida por
 * WebSocket o, al abrir la pantalla, la más reciente de GET /ejecuciones; sus
 * épocas anteriores se recuperan de /ejecuciones/{id}/metricas y se combinan
 * con los eventos `progreso` que van llegando.
 */
export function Entrenamiento() {
  const clienteConsultas = useQueryClient()
  const { consulta: consultaMetricas, estadoWs } = useMetricasEnVivo()
  const ejecuciones = useEjecuciones(EJECUCIONES_LISTADAS)
  const entrenar = useEntrenar()
  const [seguimiento, setSeguimiento] = useState<Seguimiento | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const idActual = seguimiento?.id ?? ejecuciones.data?.items[0]?.id ?? null
  const recuperada = useMetricasEjecucion(idActual, estadoWs === 'en_vivo' ? false : SONDEO_SIN_WS_MS)
  const vivo = seguimiento?.id === idActual ? seguimiento : null
  const ejecucion = elegirEjecucion(vivo?.ejecucion ?? null, recuperada.data?.ejecucion ?? null)
  const metricas = combinarMetricas(recuperada.data?.metricas ?? [], vivo?.metricas ?? [])
  const epocasTotales = ejecucion?.configuracion.epocas ?? vivo?.epocasSolicitadas ?? null
  const enCurso = ejecucion?.estado === 'en_curso' || Boolean(consultaMetricas.data?.cluster.entrenando)

  const actualizarEntrenando = (entrenando: boolean) =>
    clienteConsultas.setQueryData<RespuestaMetricas>(clavesAdmin.metricas, (anterior) =>
      anterior ? { ...anterior, cluster: { ...anterior.cluster, entrenando } } : anterior,
    )
  const refrescarHistorial = (id: string) => {
    void clienteConsultas.invalidateQueries({ queryKey: clavesAdmin.todasLasEjecuciones })
    void clienteConsultas.invalidateQueries({ queryKey: clavesAdmin.metricasEjecucion(id) })
  }

  useEventoWs('inicio', (evento: EventoWs<'inicio'>) => {
    const { datos } = evento
    setSeguimiento((anterior) => ({
      ...(anterior?.id === datos.id ? anterior : seguimientoVacio(datos.id)),
      ejecucion: datos,
    }))
    actualizarEntrenando(true)
    void clienteConsultas.invalidateQueries({ queryKey: clavesAdmin.todasLasEjecuciones })
  })

  useEventoWs('progreso', (evento: EventoWs<'progreso'>) => {
    const { datos } = evento
    setSeguimiento((anterior) => {
      const base = anterior?.id === datos.ejecucion_id ? anterior : seguimientoVacio(datos.ejecucion_id)
      return { ...base, metricas: combinarMetricas(base.metricas, [datos]) }
    })
  })

  useEventoWs('fin', (evento: EventoWs<'fin'>) => {
    const { ejecucion: terminada, evaluacion } = evento.datos
    setSeguimiento((anterior) => ({
      ...(anterior?.id === terminada.id ? anterior : seguimientoVacio(terminada.id)),
      ejecucion: terminada,
      evaluacion,
    }))
    setAviso(null)
    actualizarEntrenando(false)
    refrescarHistorial(terminada.id)
    void clienteConsultas.invalidateQueries({ queryKey: clavesAdmin.metricas })
  })

  useEventoWs('error', (evento: EventoWs<'error'>) => {
    const { datos } = evento
    setSeguimiento((anterior) => ({
      ...(anterior?.id === datos.id ? anterior : seguimientoVacio(datos.id)),
      ejecucion: datos,
    }))
    setAviso(null)
    actualizarEntrenando(false)
    refrescarHistorial(datos.id)
  })

  const iniciar = (peticion: Required<PeticionEntrenamiento>) => {
    setAviso(null)
    entrenar.mutate(peticion, {
      onSuccess: (respuesta) => {
        // El evento `inicio` puede llegar antes que la respuesta 202.
        setSeguimiento((anterior) => (anterior?.id === respuesta.id ? anterior : seguimientoVacio(respuesta.id, peticion.epocas)))
        actualizarEntrenando(true)
        void clienteConsultas.invalidateQueries({ queryKey: clavesAdmin.todasLasEjecuciones })
      },
      onError: (causa) => {
        setAviso(mensajeErrorEntrenamiento(causa))
        // Con 409 se busca la ejecución que está corriendo para mostrar su progreso.
        if (causa instanceof ErrorApi && causa.estado === 409 && !enCurso) {
          void clienteConsultas.invalidateQueries({ queryKey: clavesAdmin.todasLasEjecuciones })
        }
      },
    })
  }

  // Evaluación del entrenamiento: la del último `fin` o la que guarda la API del modelo vigente.
  let deEntrenamiento: EvaluacionEntrenamiento | null = null
  if (vivo?.evaluacion) {
    deEntrenamiento = { ejecucionId: vivo.id, evaluacion: vivo.evaluacion }
  } else if (consultaMetricas.data?.evaluacion) {
    deEntrenamiento = {
      ejecucionId: consultaMetricas.data.modelo.ejecucion_id ?? 'modelo vigente',
      evaluacion: consultaMetricas.data.evaluacion,
    }
  }

  const nodos = consultaMetricas.data?.cluster.nodos_detalle
  const filasNodos = nodos?.filter((nodo) => nodo.estado === 'healthy').reduce((suma, nodo) => suma + nodo.filas, 0) || null

  return (
    <Pagina
      titulo="Entrenamiento distribuido"
      subtitulo="Regresión logística con parameter server: el coordinador suma los gradientes que envían los nodos por TCP"
    >
      <div className="grid grid-cols-1 gap-5 min-[1180px]:grid-cols-[minmax(300px,5fr)_7fr]">
        <FormularioEntrenamiento
          alEnviar={iniciar}
          enviando={entrenar.isPending}
          aviso={aviso}
          enCurso={enCurso}
          nodos={{
            datos: nodos,
            cargando: consultaMetricas.isPending,
            error: consultaMetricas.error,
            reintentar: () => void consultaMetricas.refetch(),
          }}
        />
        <div className="flex min-w-0 flex-col gap-5">
          {idActual === null ? (
            <Tarjeta titulo="Ejecución" subtitulo="Aún no hay entrenamientos">
              {ejecuciones.isError ? (
                <MensajeError causa={ejecuciones.error} alReintentar={() => void ejecuciones.refetch()} />
              ) : (
                <p className="text-[13px] text-muted" role="status">
                  {ejecuciones.isPending
                    ? 'Buscando la última ejecución…'
                    : 'Cuando inicies un entrenamiento verás aquí su progreso época a época.'}
                </p>
              )}
            </Tarjeta>
          ) : (
            <>
              {recuperada.isError && !vivo && (
                <MensajeError causa={recuperada.error} alReintentar={() => void recuperada.refetch()} />
              )}
              <TarjetaEjecucion
                id={idActual}
                ejecucion={ejecucion}
                metricas={metricas}
                epocasTotales={epocasTotales}
                filasNodos={filasNodos}
              />
              <CurvaAprendizaje metricas={metricas} epocasTotales={epocasTotales} enCurso={ejecucion?.estado !== 'fallida'} />
            </>
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 min-[1180px]:grid-cols-[7fr_5fr]">
        <div className="min-w-0">
          <EventosEnVivo />
        </div>
        <EvaluacionModelo deEntrenamiento={deEntrenamiento} consultaMetricas={consultaMetricas} />
      </div>

      <div className="mt-5">
        <HistorialEjecuciones
          consulta={ejecuciones}
          seguida={idActual ? { id: idActual, ejecucion, metricas } : null}
        />
      </div>
    </Pagina>
  )
}
