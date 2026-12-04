import { useState } from 'react'
import type { MetricasEvaluacion, RespuestaMetricas } from '../../api/tipos.ts'
import { BloqueConsulta } from '../../componentes/EstadoConsulta.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { unirClases } from '../../componentes/clases.ts'
import { formatearEntero, formatearNumero } from '../../utilidades/formato.ts'

export interface EvaluacionEntrenamiento {
  ejecucionId: string
  evaluacion: MetricasEvaluacion
}

interface PropiedadesEvaluacion {
  /** Evaluación del último `fin` recibido o la que guarda la API del modelo vigente. */
  deEntrenamiento: EvaluacionEntrenamiento | null
  consultaMetricas: {
    data: RespuestaMetricas | undefined
    isPending: boolean
    isError: boolean
    error: unknown
    refetch: () => unknown
  }
}

type Fuente = 'entrenamiento' | 'referencia'

function Indicador({ etiqueta, valor, nota }: { etiqueta: string; valor: string; nota?: string }) {
  return (
    <div className="rounded-xl bg-bg px-3.5 py-3" title={nota}>
      <dt className="text-[12px] text-muted">{etiqueta}</dt>
      <dd className="mt-0.5 font-mono text-[17px] font-semibold text-primary">{valor}</dd>
    </div>
  )
}

function Celda({ etiqueta, valor, clase }: { etiqueta: string; valor: number; clase: string }) {
  return (
    <div className={unirClases('rounded-xl px-3.5 py-2.5', clase)}>
      <p className="text-[12px] font-medium">{etiqueta}</p>
      <p className="font-mono text-[17px] font-semibold">{formatearEntero(valor)}</p>
    </div>
  )
}

function Metricas({ evaluacion, nota }: { evaluacion: MetricasEvaluacion; nota: string }) {
  const tres = (valor: number) => formatearNumero(valor, 3)
  const { matriz } = evaluacion
  return (
    <>
      <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Indicador
          etiqueta="AUC"
          valor={evaluacion.auc > 0 ? tres(evaluacion.auc) : '—'}
          nota={evaluacion.auc > 0 ? undefined : 'La evaluación distribuida en los nodos no calcula el AUC'}
        />
        <Indicador etiqueta="Sensibilidad" valor={tres(evaluacion.sensibilidad)} />
        <Indicador etiqueta="Especificidad" valor={tres(evaluacion.especificidad)} />
        <Indicador etiqueta="Precisión" valor={tres(evaluacion.precision)} />
        <Indicador etiqueta="F1" valor={tres(evaluacion.f1)} />
        <Indicador etiqueta="Umbral" valor={formatearNumero(evaluacion.umbral, 2)} />
      </dl>
      <p className="mt-4 mb-2 text-[13px] font-medium text-muted">
        Matriz de confusión · {formatearEntero(evaluacion.n)} filas
      </p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Matriz de confusión">
        <Celda etiqueta="Verdaderos positivos (desertó y se detectó)" valor={matriz.vp} clase="bg-ok-soft text-ok" />
        <Celda etiqueta="Falsos negativos (desertó y no se detectó)" valor={matriz.fn} clase="bg-risk-soft text-risk" />
        <Celda etiqueta="Falsos positivos (alerta sin deserción)" valor={matriz.fp} clase="bg-warn-soft text-warn" />
        <Celda etiqueta="Verdaderos negativos (completó y no se alertó)" valor={matriz.vn} clase="bg-ok-soft text-ok" />
      </div>
      <p className="mt-3 text-[12px] text-subtle">{nota}</p>
    </>
  )
}

/**
 * Evaluación del modelo: la del último entrenamiento (evento `fin` o
 * `/metrics.evaluacion`) o la de referencia del PC3 (`evaluacion_referencia`).
 */
export function EvaluacionModelo({ deEntrenamiento, consultaMetricas }: PropiedadesEvaluacion) {
  const [elegida, setElegida] = useState<Fuente | null>(null)
  const fuente: Fuente = elegida ?? (deEntrenamiento ? 'entrenamiento' : 'referencia')

  const subtitulo =
    fuente === 'entrenamiento' && deEntrenamiento
      ? `Último entrenamiento distribuido (${deEntrenamiento.ejecucionId})`
      : 'Referencia: entrenamiento completo del PC3, mitad de prueba de valid_raw.csv (no usada para elegir nada)'

  return (
    <Tarjeta
      titulo="Evaluación del modelo vigente"
      subtitulo={subtitulo}
      accion={
        deEntrenamiento ? (
          <div className="flex rounded-[10px] bg-bg p-0.5 text-[12px]" role="group" aria-label="Origen de la evaluación">
            {(['entrenamiento', 'referencia'] as const).map((opcion) => (
              <button
                key={opcion}
                type="button"
                aria-pressed={fuente === opcion}
                onClick={() => setElegida(opcion)}
                className={unirClases(
                  'rounded-lg px-2.5 py-1 font-semibold',
                  fuente === opcion ? 'bg-surface text-primary shadow-sm' : 'text-muted hover:text-ink',
                )}
              >
                {opcion === 'entrenamiento' ? 'Último' : 'Referencia'}
              </button>
            ))}
          </div>
        ) : undefined
      }
    >
      {fuente === 'entrenamiento' && deEntrenamiento ? (
        <Metricas
          evaluacion={deEntrenamiento.evaluacion}
          nota={`Evaluación distribuida al terminar el entrenamiento: cada nodo evaluó el modelo sobre su propio fragmento de datos y el coordinador sumó las matrices; no es un conjunto separado.${deEntrenamiento.evaluacion.auc > 0 ? '' : ' El AUC no se calcula en esta evaluación.'}`}
        />
      ) : (
        <BloqueConsulta
          consulta={consultaMetricas}
          esVacio={(datos) => datos.evaluacion_referencia === null}
          mensajeVacio="La API no pudo leer la evaluación de referencia (reports/go/completo_metricas.json)."
        >
          {(datos) =>
            datos.evaluacion_referencia && (
              <Metricas
                evaluacion={datos.evaluacion_referencia.metricas_prueba}
                nota={`Cifras de reports/go/completo_metricas.json (GET /metrics → evaluacion_referencia): modelo entrenado con ${formatearEntero(datos.evaluacion_referencia.filas_train)} filas y umbral elegido en la mitad de validación; aquí se mide en la mitad de prueba.`}
              />
            )
          }
        </BloqueConsulta>
      )}
    </Tarjeta>
  )
}
