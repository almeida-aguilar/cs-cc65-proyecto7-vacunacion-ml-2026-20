import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { formatearNumero } from '../utilidades/formato.ts'
import { unirClases } from './clases.ts'

export interface PuntoGrafico {
  x: number
  y: number
}

export interface SerieGrafico {
  id: string
  nombre: string
  puntos: PuntoGrafico[]
  /** Clase de trazo de Tailwind (p. ej. `stroke-primary`). */
  claseTrazo: string
  /** Patrón de guiones para distinguir series sin depender del color. */
  guiones?: string
  /** Dibuja un círculo en cada punto (curvas por época). */
  conPuntos?: boolean
}

export interface LineaReferencia {
  valor: number
  etiqueta: string
  claseTrazo: string
}

interface PropiedadesGraficoLineas {
  series: SerieGrafico[]
  /** Dominio del eje X; si se omite, sale de los datos. */
  xMin?: number
  xMax?: number
  /** Valores del eje X que llevan etiqueta (por defecto, ticks automáticos). */
  marcasX?: number[]
  /** Formato de las marcas del eje Y; `decimales` es lo mínimo para que las marcas se distingan. */
  formatoY: (valor: number, decimales: number) => string
  formatoX?: (valor: number) => string
  etiquetaX: string
  lineasReferencia?: LineaReferencia[]
  /** Descripción para lectores de pantalla (incluye el último valor). */
  descripcion: string
  alto?: number
  /** El eje Y empieza en cero (latencias); si no, se ajusta a los datos. */
  desdeCero?: boolean
  className?: string
}

const ANCHO_INICIAL = 640
const MARGEN = { izquierda: 54, derecha: 14, arriba: 12, abajo: 34 }

/** Ticks «redondos» (1, 2, 5 × 10^n) que cubren [minimo, maximo]. */
function marcasRedondas(minimo: number, maximo: number, cantidad = 5): number[] {
  if (!Number.isFinite(minimo) || !Number.isFinite(maximo)) return []
  if (minimo === maximo) {
    const margen = Math.abs(minimo) * 0.05 || 1
    minimo -= margen
    maximo += margen
  }
  const bruto = (maximo - minimo) / Math.max(cantidad - 1, 1)
  const potencia = 10 ** Math.floor(Math.log10(bruto))
  const paso = [1, 2, 2.5, 5, 10].map((factor) => factor * potencia).find((candidato) => candidato >= bruto) ?? bruto
  const inicio = Math.floor(minimo / paso) * paso
  const marcas: number[] = []
  // Se agregan marcas hasta cubrir el máximo, para que ningún punto quede fuera del eje.
  for (let indice = 0; indice < 50; indice += 1) {
    const valor = Math.round((inicio + indice * paso) / paso) * paso
    marcas.push(valor)
    if (valor >= maximo) break
  }
  return marcas
}

/**
 * Gráfico de líneas en SVG propio (sin librerías): ejes con valores, líneas de
 * referencia horizontales y leyenda aparte. Es una imagen con descripción
 * accesible; los datos exactos van en la tabla que acompaña a cada gráfico.
 */
export function GraficoLineas({
  series,
  xMin,
  xMax,
  marcasX,
  formatoY,
  formatoX = (valor) => formatearNumero(valor, 0),
  etiquetaX,
  lineasReferencia = [],
  descripcion,
  alto = 240,
  desdeCero = false,
  className,
}: PropiedadesGraficoLineas) {
  const idRecorte = useId()
  const contenedor = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(ANCHO_INICIAL)

  // El SVG usa el ancho real en píxeles para que los textos de los ejes no se escalen.
  useEffect(() => {
    const elemento = contenedor.current
    if (!elemento) return
    const observador = new ResizeObserver(([entrada]) => {
      const medido = Math.round(entrada?.contentRect.width ?? 0)
      if (medido > 0) setAncho(Math.max(medido, 240))
    })
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [])
  const puntos = series.flatMap((serie) => serie.puntos)
  const valoresY = [...puntos.map((punto) => punto.y), ...lineasReferencia.map((linea) => linea.valor)]
  const valoresX = puntos.map((punto) => punto.x)

  const xDesde = xMin ?? (valoresX.length ? Math.min(...valoresX) : 0)
  const xHasta = Math.max(xMax ?? (valoresX.length ? Math.max(...valoresX) : 1), xDesde + 1)
  const yMinimoDatos = valoresY.length ? Math.min(...valoresY) : 0
  const yMaximoDatos = valoresY.length ? Math.max(...valoresY) : 1
  const margenY = (yMaximoDatos - yMinimoDatos) * 0.08
  const marcasY = marcasRedondas(desdeCero ? 0 : yMinimoDatos - margenY, yMaximoDatos + margenY, 5)
  const yDesde = marcasY[0] ?? 0
  const pasoY = marcasY.length > 1 ? Math.abs((marcasY[1] ?? 0) - yDesde) : 1
  const decimalesY = pasoY >= 1 ? 0 : Math.min(Math.ceil(-Math.log10(pasoY) - 1e-9), 6)
  const yHasta = Math.max(marcasY[marcasY.length - 1] ?? 1, yDesde + Number.EPSILON)

  const anchoUtil = ancho - MARGEN.izquierda - MARGEN.derecha
  const altoUtil = alto - MARGEN.arriba - MARGEN.abajo
  const posX = (valor: number) => MARGEN.izquierda + ((valor - xDesde) / (xHasta - xDesde)) * anchoUtil
  const posY = (valor: number) => MARGEN.arriba + (1 - (valor - yDesde) / (yHasta - yDesde)) * altoUtil
  const ticksX = (marcasX ?? marcasRedondas(xDesde, xHasta, 8)).filter((valor) => valor >= xDesde && valor <= xHasta)

  return (
    <div ref={contenedor} className={unirClases('w-full', className)}>
      <svg
        viewBox={`0 0 ${ancho} ${alto}`}
        width={ancho}
        height={alto}
        className="block max-w-full overflow-visible font-mono"
        role="img"
        aria-label={descripcion}
      >
        <defs>
          <clipPath id={idRecorte}>
            <rect x={MARGEN.izquierda - 6} y={MARGEN.arriba - 6} width={anchoUtil + 12} height={altoUtil + 12} />
          </clipPath>
        </defs>
        {marcasY.map((valor) => (
          <g key={`y-${valor}`}>
            <line
              x1={MARGEN.izquierda}
              x2={ancho - MARGEN.derecha}
              y1={posY(valor)}
              y2={posY(valor)}
              className="stroke-border"
              strokeDasharray="3 4"
            />
            <text x={MARGEN.izquierda - 8} y={posY(valor) + 4} textAnchor="end" className="fill-subtle text-[11px]">
              {formatoY(valor, decimalesY)}
            </text>
          </g>
        ))}
        {ticksX.map((valor) => (
          <text key={`x-${valor}`} x={posX(valor)} y={alto - MARGEN.abajo + 18} textAnchor="middle" className="fill-subtle text-[11px]">
            {formatoX(valor)}
          </text>
        ))}
        <text x={ancho - MARGEN.derecha} y={alto - 2} textAnchor="end" className="fill-subtle font-sans text-[11px]">
          {etiquetaX}
        </text>
        <g clipPath={`url(#${idRecorte})`}>
          {lineasReferencia.map((linea) => (
            <line
              key={linea.etiqueta}
              x1={MARGEN.izquierda}
              x2={ancho - MARGEN.derecha}
              y1={posY(linea.valor)}
              y2={posY(linea.valor)}
              strokeWidth={1.5}
              strokeDasharray="6 4"
              className={linea.claseTrazo}
            >
              <title>{linea.etiqueta}</title>
            </line>
          ))}
          {series.map((serie) => {
            const ordenados = [...serie.puntos].sort((a, b) => a.x - b.x)
            const trazo = ordenados
              .map((punto, indice) => `${indice === 0 ? 'M' : 'L'} ${posX(punto.x).toFixed(1)} ${posY(punto.y).toFixed(1)}`)
              .join(' ')
            return (
              <g key={serie.id}>
                <path
                  d={trazo}
                  fill="none"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={serie.guiones}
                  className={serie.claseTrazo}
                />
                {serie.conPuntos &&
                  ordenados.map((punto) => (
                    <circle
                      key={punto.x}
                      cx={posX(punto.x)}
                      cy={posY(punto.y)}
                      r={4}
                      strokeWidth={2}
                      className={unirClases('fill-surface', serie.claseTrazo)}
                    />
                  ))}
              </g>
            )
          })}
        </g>
      </svg>
    </div>
  )
}

interface PropiedadesMuestraLeyenda {
  claseTrazo: string
  guiones?: string
  children: ReactNode
}

/** Elemento de leyenda: segmento con el mismo color y guiones que la serie. */
export function MuestraLeyenda({ claseTrazo, guiones, children }: PropiedadesMuestraLeyenda) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
      <svg viewBox="0 0 24 8" className="h-2 w-6 shrink-0" aria-hidden="true">
        <line x1={1} x2={23} y1={4} y2={4} strokeWidth={2.5} strokeDasharray={guiones} className={claseTrazo} />
      </svg>
      {children}
    </span>
  )
}

interface PropiedadesTablaDatos {
  resumen: string
  encabezados: string[]
  filas: (string | number)[][]
}

/** Alternativa accesible de un gráfico: tabla plegable con los valores. */
export function TablaDatosGrafico({ resumen, encabezados, filas }: PropiedadesTablaDatos) {
  if (filas.length === 0) return null
  return (
    <details className="mt-2 text-[12px] text-muted">
      <summary className="cursor-pointer rounded font-medium text-primary hover:underline">{resumen}</summary>
      <div className="mt-2 max-h-56 overflow-auto rounded-[10px] border border-border">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-bg">
            <tr>
              {encabezados.map((encabezado) => (
                <th key={encabezado} scope="col" className="px-3 py-1.5 font-semibold text-muted">
                  {encabezado}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono text-ink">
            {filas.map((fila, indice) => (
              <tr key={indice} className="border-t border-border">
                {fila.map((celda, columna) => (
                  <td key={columna} className="px-3 py-1">
                    {celda}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
