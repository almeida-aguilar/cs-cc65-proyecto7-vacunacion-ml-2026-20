import { AlertTriangle } from 'lucide-react'
import type { Ejecucion, Metrica } from '../../api/tipos.ts'
import { GraficoLineas, MuestraLeyenda, TablaDatosGrafico, type SerieGrafico } from '../../componentes/GraficoLineas.tsx'
import { Insignia } from '../../componentes/Insignia.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearEntero, formatearHace, formatearHora, formatearNumero, formatearSegundos } from '../../utilidades/formato.ts'
import { useAhora } from '../../utilidades/useAhora.ts'
import { fechaValida, textoEstadoEjecucion, varianteEstadoEjecucion } from '../admin/textosAdmin.ts'
import { aucValidacion, mejorMetrica } from './seguimiento.ts'

interface PropiedadesTarjetaEjecucion {
  id: string
  ejecucion: Ejecucion | null
  metricas: Metrica[]
  epocasTotales: number | null
  /** Filas según la telemetría de los nodos (respaldo mientras la ejecución no las informa). */
  filasNodos: number | null
}

function Dato({ etiqueta, valor, titulo }: { etiqueta: string; valor: string; titulo?: string }) {
  return (
    <div className="rounded-xl bg-bg px-3.5 py-3" title={titulo}>
      <dt className="text-[12px] text-muted">{etiqueta}</dt>
      <dd className="mt-0.5 font-mono text-[16px] font-semibold text-ink">{valor}</dd>
    </div>
  )
}

/** Ejecución seguida: estado, barra «Época N de M» y datos clave. */
export function TarjetaEjecucion({ id, ejecucion, metricas, epocasTotales, filasNodos }: PropiedadesTarjetaEjecucion) {
  const ahora = useAhora(1000)
  const estado = ejecucion?.estado ?? 'en_curso'
  const ultima = metricas[metricas.length - 1]
  const epocaActual = ultima?.epoca ?? 0
  const total = epocasTotales ?? ejecucion?.configuracion.epocas ?? null
  const porcentaje = total ? Math.min(100, Math.round((epocaActual / total) * 100)) : 0
  const mejor = mejorMetrica(metricas)
  const auc = aucValidacion(metricas)
  const nodosActivos = ultima?.nodos ?? ejecucion?.nodos ?? null
  const filas = ejecucion?.filas_totales || filasNodos

  let detalleInicio = 'Esperando el evento «inicio»…'
  if (ejecucion) {
    const inicio = new Date(ejecucion.inicio).getTime()
    detalleInicio =
      estado === 'en_curso'
        ? `Iniciada a las ${formatearHora(ejecucion.inicio)} (${formatearHace(ahora - inicio)})`
        : `Iniciada a las ${formatearHora(ejecucion.inicio)}${fechaValida(ejecucion.fin) ? ` · terminó a las ${formatearHora(ejecucion.fin)}` : ''} · duración ${formatearSegundos(ejecucion.segundos)}`
  }

  return (
    <Tarjeta
      titulo={`Ejecución ${id}`}
      subtitulo={detalleInicio}
      accion={<Insignia variante={varianteEstadoEjecucion(estado)}>{textoEstadoEjecucion(estado)}</Insignia>}
    >
      <div className="mb-1.5 flex items-center justify-between text-[13px]">
        <span id={`progreso-${id}`} className="font-semibold text-ink">
          {total ? `Época ${epocaActual} de ${total}` : `Época ${epocaActual}`}
        </span>
        <span className="font-mono font-semibold text-primary">{total ? `${porcentaje} %` : '—'}</span>
      </div>
      <div
        role="progressbar"
        aria-labelledby={`progreso-${id}`}
        aria-valuemin={0}
        aria-valuemax={total ?? undefined}
        aria-valuenow={epocaActual}
        className="h-2.5 w-full rounded-full bg-bg"
      >
        <div
          className={estado === 'fallida' ? 'h-full rounded-full bg-risk' : 'h-full rounded-full bg-primary transition-[width] duration-500'}
          style={{ width: `${porcentaje}%` }}
        />
      </div>

      {ejecucion?.estado === 'fallida' && ejecucion.error && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-[10px] bg-risk-soft px-3 py-2.5 text-[13px] text-risk">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold">El entrenamiento falló:</strong> {ejecucion.error}
          </span>
        </p>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <Dato etiqueta="Nodos activos" valor={nodosActivos === null ? '—' : formatearEntero(nodosActivos)} />
        <Dato
          etiqueta="Filas totales"
          valor={filas ? formatearEntero(filas) : '—'}
          titulo={ejecucion?.filas_totales ? undefined : 'Suma de las filas que informan los nodos'}
        />
        <Dato
          etiqueta="Mejor época"
          valor={ejecucion?.mejor_epoca ? String(ejecucion.mejor_epoca) : mejor ? String(mejor.epoca) : '—'}
        />
        <Dato
          etiqueta="AUC validación"
          valor={auc === null ? '—' : formatearNumero(auc, 4)}
          titulo={auc === null ? 'La API no evalúa un conjunto de validación en cada época del entrenamiento distribuido' : undefined}
        />
      </dl>
    </Tarjeta>
  )
}

interface PropiedadesCurva {
  metricas: Metrica[]
  epocasTotales: number | null
  enCurso: boolean
}

/** Curva de aprendizaje: pérdida de entrenamiento (y de validación si existe) por época. */
export function CurvaAprendizaje({ metricas, epocasTotales, enCurso }: PropiedadesCurva) {
  const conValidacion = metricas.some((metrica) => metrica.validacion)
  const series: SerieGrafico[] = [
    {
      id: 'entrenamiento',
      nombre: 'Entrenamiento',
      puntos: metricas.map((metrica) => ({ x: metrica.epoca, y: metrica.perdida })),
      claseTrazo: 'stroke-primary',
      conPuntos: true,
    },
  ]
  if (conValidacion) {
    series.push({
      id: 'validacion',
      nombre: 'Validación',
      puntos: metricas.flatMap((metrica) =>
        metrica.validacion ? [{ x: metrica.epoca, y: metrica.validacion.perdida_log }] : [],
      ),
      claseTrazo: 'stroke-rural',
      guiones: '7 4',
      conPuntos: true,
    })
  }
  const ultima = metricas[metricas.length - 1]
  const ultimaEpocaEje = Math.max(epocasTotales ?? 0, ultima?.epoca ?? 0, 2)
  const pasoEje = Math.ceil(ultimaEpocaEje / 12)
  const marcasX = Array.from({ length: ultimaEpocaEje }, (_, indice) => indice + 1).filter(
    (epoca) => epoca === 1 || epoca % pasoEje === 0,
  )
  const descripcion = ultima
    ? `Curva de aprendizaje con ${metricas.length} épocas. Última época ${ultima.epoca}: pérdida de entrenamiento ${formatearNumero(ultima.perdida, 4)}${ultima.validacion ? `, de validación ${formatearNumero(ultima.validacion.perdida_log, 4)}` : ''}.`
    : 'Curva de aprendizaje sin épocas todavía.'

  return (
    <Tarjeta titulo="Curva de aprendizaje" subtitulo="Pérdida logarítmica por época (evento «progreso»)">
      {metricas.length === 0 ? (
        <div className="flex h-[200px] items-center justify-center rounded-xl bg-bg text-[13px] text-muted" role="status">
          {enCurso ? 'Esperando la primera época…' : 'Esta ejecución no registró épocas.'}
        </div>
      ) : (
        <GraficoLineas
          series={series}
          xMin={1}
          xMax={ultimaEpocaEje}
          marcasX={marcasX}
          formatoY={(valor, decimales) => formatearNumero(valor, Math.max(decimales, 2))}
          etiquetaX="Época"
          descripcion={descripcion}
        />
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <MuestraLeyenda claseTrazo="stroke-primary">
          Entrenamiento {ultima ? <strong className="font-mono text-ink">{formatearNumero(ultima.perdida, 4)}</strong> : null}
        </MuestraLeyenda>
        {conValidacion ? (
          <MuestraLeyenda claseTrazo="stroke-rural" guiones="7 4">
            Validación{' '}
            {ultima?.validacion ? (
              <strong className="font-mono text-ink">{formatearNumero(ultima.validacion.perdida_log, 4)}</strong>
            ) : null}
          </MuestraLeyenda>
        ) : (
          metricas.length > 0 && (
            <span className="text-[12px] text-subtle">
              Sin pérdida de validación: el entrenamiento distribuido de la API no evalúa un conjunto aparte en cada época.
            </span>
          )
        )}
      </div>
      <TablaDatosGrafico
        resumen="Ver los valores por época"
        encabezados={['Época', 'Pérdida entrenamiento', 'Pérdida validación', 'AUC', 'Duración', 'Mejor']}
        filas={metricas.map((metrica) => [
          metrica.epoca,
          formatearNumero(metrica.perdida, 4),
          metrica.validacion ? formatearNumero(metrica.validacion.perdida_log, 4) : '—',
          metrica.validacion?.auc ? formatearNumero(metrica.validacion.auc, 4) : '—',
          `${formatearEntero(metrica.duracion_ms)} ms`,
          metrica.es_mejor ? 'sí' : '',
        ])}
      />
    </Tarjeta>
  )
}
