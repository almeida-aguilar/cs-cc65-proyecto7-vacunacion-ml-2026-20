import { GitCompareArrows } from 'lucide-react'
import { useState } from 'react'
import { useMetricasDeEjecuciones } from '../../api/consultas.ts'
import type { Ejecucion, Metrica, RespuestaEjecuciones } from '../../api/tipos.ts'
import { BloqueConsulta, MensajeVacio } from '../../componentes/EstadoConsulta.tsx'
import { GraficoLineas, MuestraLeyenda, TablaDatosGrafico, type SerieGrafico } from '../../componentes/GraficoLineas.tsx'
import { Insignia } from '../../componentes/Insignia.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearFechaHora, formatearNumero, formatearSegundos } from '../../utilidades/formato.ts'
import { PALETA_SERIES, textoEstadoEjecucion, varianteEstadoEjecucion } from '../admin/textosAdmin.ts'
import { aucValidacion } from './seguimiento.ts'

const MAXIMO_COMPARADAS = PALETA_SERIES.length

interface PropiedadesHistorial {
  consulta: {
    data: RespuestaEjecuciones | undefined
    isPending: boolean
    isError: boolean
    error: unknown
    refetch: () => unknown
  }
  /** Ejecución seguida en vivo: sus métricas reemplazan a las recuperadas. */
  seguida: { id: string; ejecucion: Ejecucion | null; metricas: Metrica[] } | null
}

interface FilaHistorial {
  ejecucion: Ejecucion
  metricas: Metrica[] | null
  cargando: boolean
  fallo: boolean
}

function Comparacion({ filas }: { filas: FilaHistorial[] }) {
  const series: SerieGrafico[] = filas.map((fila, indice) => {
    const estilo = PALETA_SERIES[indice % PALETA_SERIES.length] ?? PALETA_SERIES[0]
    return {
      id: fila.ejecucion.id,
      nombre: fila.ejecucion.id,
      puntos: (fila.metricas ?? []).map((metrica) => ({ x: metrica.epoca, y: metrica.perdida })),
      claseTrazo: estilo?.trazo ?? 'stroke-primary',
      guiones: estilo?.guiones,
      conPuntos: (fila.metricas?.length ?? 0) <= 15,
    }
  })
  const maximaEpoca = Math.max(2, ...filas.flatMap((fila) => (fila.metricas ?? []).map((metrica) => metrica.epoca)))
  const epocas = Array.from({ length: maximaEpoca }, (_, indice) => indice + 1)
  const paso = Math.ceil(maximaEpoca / 12)
  const conDatos = filas.filter((fila) => (fila.metricas?.length ?? 0) > 0)
  const descripcion = `Comparación de la pérdida de entrenamiento por época de ${filas.length} ejecuciones. ${conDatos
    .map((fila) => {
      const ultima = fila.metricas?.[fila.metricas.length - 1]
      return ultima ? `${fila.ejecucion.id}: ${formatearNumero(ultima.perdida, 4)} en la época ${ultima.epoca}` : ''
    })
    .join('; ')}.`

  if (filas.some((fila) => fila.cargando)) {
    return <p className="text-[13px] text-muted" role="status">Cargando las curvas…</p>
  }
  if (conDatos.length < 2) {
    return (
      <MensajeVacio>
        Al menos dos de las ejecuciones elegidas deben tener épocas registradas para comparar (las fallidas al conectar no tienen).
      </MensajeVacio>
    )
  }
  return (
    <>
      <GraficoLineas
        series={series}
        xMin={1}
        xMax={maximaEpoca}
        marcasX={epocas.filter((epoca) => epoca === 1 || epoca % paso === 0)}
        formatoY={(valor, decimales) => formatearNumero(valor, Math.max(decimales, 2))}
        etiquetaX="Época"
        descripcion={descripcion}
        alto={260}
      />
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
        {series.map((serie, indice) => {
          const fila = filas[indice]
          const ultima = fila?.metricas?.[fila.metricas.length - 1]
          return (
            <MuestraLeyenda key={serie.id} claseTrazo={serie.claseTrazo} guiones={serie.guiones}>
              <span className="font-mono">{serie.nombre}</span>
              {fila && (
                <span className="text-subtle">
                  (lote {fila.ejecucion.configuracion.tamano_lote}, tasa {formatearNumero(fila.ejecucion.configuracion.tasa_aprendizaje, 3)}
                  {ultima ? `, final ${formatearNumero(ultima.perdida, 4)}` : ''})
                </span>
              )}
            </MuestraLeyenda>
          )
        })}
      </div>
      <TablaDatosGrafico
        resumen="Ver las pérdidas por época en una tabla"
        encabezados={['Época', ...filas.map((fila) => fila.ejecucion.id)]}
        filas={epocas.map((epoca) => [
          epoca,
          ...filas.map((fila) => {
            const metrica = fila.metricas?.find((actual) => actual.epoca === epoca)
            return metrica ? formatearNumero(metrica.perdida, 4) : '—'
          }),
        ])}
      />
    </>
  )
}

function TablaEjecuciones({ items, seguida }: { items: Ejecucion[]; seguida: PropiedadesHistorial['seguida'] }) {
  const [seleccion, setSeleccion] = useState<string[]>([])
  const detalles = useMetricasDeEjecuciones(items.map((ejecucion) => ejecucion.id))

  const filas: FilaHistorial[] = items.map((ejecucion, indice) => {
    const detalle = detalles[indice]
    if (seguida && seguida.id === ejecucion.id && seguida.metricas.length > 0) {
      return { ejecucion: seguida.ejecucion ?? ejecucion, metricas: seguida.metricas, cargando: false, fallo: false }
    }
    return {
      ejecucion: detalle?.data?.ejecucion ?? ejecucion,
      metricas: detalle?.data?.metricas ?? null,
      cargando: detalle?.isPending ?? true,
      fallo: detalle?.isError ?? false,
    }
  })
  const elegidas = filas.filter((fila) => seleccion.includes(fila.ejecucion.id))

  const alternar = (id: string) =>
    setSeleccion((anterior) => (anterior.includes(id) ? anterior.filter((actual) => actual !== id) : [...anterior, id]))

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-[13px]">
          <caption className="sr-only">Ejecuciones de entrenamiento, las más recientes primero</caption>
          <thead>
            <tr className="bg-bg text-[12px] text-muted">
              <th scope="col" className="rounded-l-[10px] px-3 py-2 font-semibold">
                Comparar
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">Ejecución</th>
              <th scope="col" className="px-3 py-2 font-semibold">Estado</th>
              <th scope="col" className="px-3 py-2 font-semibold">Inicio</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Épocas</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Pérdida final</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">AUC</th>
              <th scope="col" className="rounded-r-[10px] px-3 py-2 text-right font-semibold">Duración</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ ejecucion, metricas, cargando, fallo }) => {
              const marcada = seleccion.includes(ejecucion.id)
              const lleno = !marcada && seleccion.length >= MAXIMO_COMPARADAS
              const ultima = metricas?.[metricas.length - 1]
              const auc = metricas ? aucValidacion(metricas) : null
              const pendiente = cargando ? '…' : fallo ? 'error' : '—'
              return (
                <tr key={ejecucion.id} className="border-b border-border last:border-b-0">
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={marcada}
                      disabled={lleno}
                      onChange={() => alternar(ejecucion.id)}
                      aria-label={`Comparar ${ejecucion.id}`}
                      title={lleno ? `Puedes comparar hasta ${MAXIMO_COMPARADAS} ejecuciones` : undefined}
                    />
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[12.5px] font-semibold whitespace-nowrap text-ink">{ejecucion.id}</td>
                  <td className="px-3 py-2.5">
                    <Insignia variante={varianteEstadoEjecucion(ejecucion.estado)}>{textoEstadoEjecucion(ejecucion.estado)}</Insignia>
                    {ejecucion.error && (
                      <p className="mt-1 max-w-[260px] text-[11.5px] text-risk" title={ejecucion.error}>
                        {ejecucion.error}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-muted">{formatearFechaHora(ejecucion.inicio)}</td>
                  <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                    {metricas ? metricas.length : pendiente} / {ejecucion.configuracion.epocas}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">{ultima ? formatearNumero(ultima.perdida, 4) : pendiente}</td>
                  <td className="px-3 py-2.5 text-right font-mono" title={auc === null ? 'Sin AUC de validación por época' : undefined}>
                    {auc === null ? '—' : formatearNumero(auc, 4)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                    {ejecucion.estado === 'en_curso' ? 'en curso' : formatearSegundos(ejecucion.segundos)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <section aria-labelledby="titulo-comparacion" className="mt-5 border-t border-border pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 id="titulo-comparacion" className="flex items-center gap-2 text-[14px] font-bold text-ink">
            <GitCompareArrows className="size-4 text-primary" aria-hidden="true" />
            Comparar curvas de pérdida
          </h3>
          {seleccion.length > 0 && (
            <button type="button" className="rounded text-[12px] font-semibold text-primary hover:underline" onClick={() => setSeleccion([])}>
              Quitar selección ({seleccion.length})
            </button>
          )}
        </div>
        {elegidas.length < 2 ? (
          <MensajeVacio>
            Marca dos o más ejecuciones en la columna «Comparar» para ver sus curvas de pérdida en un mismo gráfico (hasta{' '}
            {MAXIMO_COMPARADAS}).
          </MensajeVacio>
        ) : (
          <Comparacion filas={elegidas} />
        )}
      </section>
    </>
  )
}

/** Ejecuciones recientes (GET /ejecuciones) y comparación de sus curvas. */
export function HistorialEjecuciones({ consulta, seguida }: PropiedadesHistorial) {
  return (
    <Tarjeta
      titulo="Ejecuciones"
      subtitulo="Últimos entrenamientos guardados (GET /ejecuciones); cada curva sale de /ejecuciones/{id}/metricas"
    >
      <BloqueConsulta
        consulta={consulta}
        esVacio={(datos) => datos.items.length === 0}
        mensajeVacio="Todavía no hay ejecuciones registradas. Inicia un entrenamiento para crear la primera."
      >
        {(datos) => <TablaEjecuciones items={datos.items} seguida={seguida} />}
      </BloqueConsulta>
    </Tarjeta>
  )
}
