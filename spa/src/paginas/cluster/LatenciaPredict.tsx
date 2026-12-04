import type { ResumenLatencias } from '../../api/tipos.ts'
import { MensajeVacio } from '../../componentes/EstadoConsulta.tsx'
import { GraficoLineas, MuestraLeyenda, TablaDatosGrafico } from '../../componentes/GraficoLineas.tsx'
import { Insignia } from '../../componentes/Insignia.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearMs, formatearNumero } from '../../utilidades/formato.ts'

/** Objetivo de latencia de /predict del caso (p95 por debajo de 100 ms). */
export const LIMITE_LATENCIA_MS = 100

/** Línea con las últimas 100 latencias de /predict y sus líneas de mediana y p95. */
export function LatenciaPredict({ latencia }: { latencia: ResumenLatencias }) {
  const { serie } = latencia
  const ultima = serie[serie.length - 1]
  const cumple = latencia.p95_ms < LIMITE_LATENCIA_MS
  return (
    <Tarjeta
      titulo="Latencia de /predict"
      subtitulo={
        serie.length > 0
          ? `Últimas ${serie.length} peticiones · máxima ${formatearMs(latencia.maxima_ms)}`
          : 'Últimas 100 peticiones'
      }
    >
      {serie.length === 0 ? (
        <MensajeVacio>Aún no hay predicciones medidas.</MensajeVacio>
      ) : (
        <>
          <GraficoLineas
            series={[
              {
                id: 'latencia',
                nombre: 'Latencia',
                puntos: serie.map((valor, indice) => ({ x: indice + 1, y: valor })),
                claseTrazo: 'stroke-primary',
              },
            ]}
            xMin={1}
            xMax={Math.max(serie.length, 2)}
            lineasReferencia={[
              { valor: latencia.mediana_ms, etiqueta: `Mediana ${formatearMs(latencia.mediana_ms)}`, claseTrazo: 'stroke-ok' },
              { valor: latencia.p95_ms, etiqueta: `p95 ${formatearMs(latencia.p95_ms)}`, claseTrazo: 'stroke-warn' },
            ]}
            formatoY={(valor, decimales) => formatearNumero(valor, decimales)}
            etiquetaX="Petición · eje Y en ms"
            desdeCero
            alto={200}
            descripcion={`Latencia de las últimas ${serie.length} predicciones. Última ${formatearMs(ultima ?? 0)}, mediana ${formatearMs(latencia.mediana_ms)}, p95 ${formatearMs(latencia.p95_ms)}.`}
          />
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <MuestraLeyenda claseTrazo="stroke-ok" guiones="6 4">
              Mediana <strong className="font-mono text-ink">{formatearMs(latencia.mediana_ms)}</strong>
            </MuestraLeyenda>
            <MuestraLeyenda claseTrazo="stroke-warn" guiones="6 4">
              p95 <strong className="font-mono text-ink">{formatearMs(latencia.p95_ms)}</strong>
            </MuestraLeyenda>
            <Insignia variante={cumple ? 'ok' : 'riesgo'}>
              {cumple ? `p95 < ${LIMITE_LATENCIA_MS} ms ✓` : `p95 supera ${LIMITE_LATENCIA_MS} ms`}
            </Insignia>
          </div>
          <TablaDatosGrafico
            resumen="Ver las latencias en una tabla"
            encabezados={['Petición', 'Latencia']}
            filas={serie.map((valor, indice) => [indice + 1, formatearMs(valor)])}
          />
        </>
      )}
    </Tarjeta>
  )
}
