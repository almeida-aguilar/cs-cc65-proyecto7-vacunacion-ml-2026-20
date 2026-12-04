import { useEscalamiento } from '../../api/consultas.ts'
import type { FilaEscalamiento } from '../../api/tipos.ts'
import { BarraHorizontal } from '../../componentes/BarraHorizontal.tsx'
import { BloqueConsulta } from '../../componentes/EstadoConsulta.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearNumero, formatearRazon } from '../../utilidades/formato.ts'

/** Tolerancia relativa con la que se considera igual la pérdida final (como cmd/benchmark). */
const TOLERANCIA_PERDIDA = 1e-9

function tituloSerie(nucleos: string): string {
  if (nucleos === 'todos') return 'Todos los núcleos de cada nodo'
  return nucleos === '1' ? '1 núcleo por nodo' : `${nucleos} núcleos por nodo`
}

function textoNodos(nodos: number): string {
  return nodos === 1 ? '1 nodo' : `${nodos} nodos`
}

/** Conclusión sobre la pérdida final, solo si los datos la respaldan. */
function conclusionPerdida(filas: FilaEscalamiento[]): string {
  const perdidas = filas.map((fila) => fila.perdida_final)
  const minima = Math.min(...perdidas)
  const maxima = Math.max(...perdidas)
  if ((maxima - minima) / Math.max(Math.abs(maxima), Number.EPSILON) <= TOLERANCIA_PERDIDA) {
    const nodos = [...new Set(filas.map((fila) => fila.nodos))].sort((a, b) => a - b)
    return `La pérdida final es idéntica en las ${filas.length} corridas (${formatearNumero(minima, 5)}) con ${nodos.join(', ').replace(/, (\d+)$/, ' y $1')} nodos: el resultado no depende de cómo se reparten los datos entre nodos.`
  }
  return `La pérdida final varía entre ${formatearNumero(minima, 5)} y ${formatearNumero(maxima, 5)} según la configuración, así que la partición sí influye en el resultado.`
}

function Serie({ nucleos, filas }: { nucleos: string; filas: FilaEscalamiento[] }) {
  const maximo = Math.max(...filas.map((fila) => fila.segundos))
  const ordenadas = [...filas].sort((a, b) => a.nodos - b.nodos)
  return (
    <div>
      <h3 className="mb-2 text-[12.5px] font-semibold text-muted">{tituloSerie(nucleos)}</h3>
      <ul className="space-y-2.5">
        {ordenadas.map((fila) => (
          <li key={fila.nodos} className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-3 text-[13px]">
            <span className="text-ink">{textoNodos(fila.nodos)}</span>
            <BarraHorizontal valor={fila.segundos} maximo={maximo} color={fila.nodos === 1 ? 'bg-chart' : 'bg-primary'} />
            <span className="text-right font-mono text-ink">
              {formatearNumero(fila.segundos, 3)} s{' '}
              <span className="font-semibold text-primary">{formatearRazon(fila.speedup)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** GET /admin/escalamiento: tiempo de entrenamiento por número de nodos y speedup. */
export function Escalamiento() {
  const consulta = useEscalamiento()
  return (
    <Tarjeta titulo="Escalamiento" subtitulo="Tiempo de 30 épocas sobre 1.199.305 filas (reports/pc4) · speedup frente a 1 nodo">
      <BloqueConsulta consulta={consulta} esVacio={(datos) => datos.items.length === 0} mensajeVacio="No hay corridas de escalamiento.">
        {(datos) => {
          const series = [...new Set(datos.items.map((fila) => fila.nucleos_por_nodo))]
          const mejorPorSerie = series.map((nucleos) => {
            const filas = datos.items.filter((fila) => fila.nucleos_por_nodo === nucleos)
            const mejor = filas.reduce((a, b) => (b.speedup > a.speedup ? b : a))
            return `${tituloSerie(nucleos).toLowerCase()}: ${formatearRazon(mejor.speedup)} con ${textoNodos(mejor.nodos)}`
          })
          return (
            <>
              <div className="space-y-5">
                {series.map((nucleos) => (
                  <Serie key={nucleos} nucleos={nucleos} filas={datos.items.filter((fila) => fila.nucleos_por_nodo === nucleos)} />
                ))}
              </div>
              <p className="mt-4 text-[12px] text-muted">Mayor speedup — {mejorPorSerie.join('; ')}.</p>
              <p className="mt-2 text-[12px] text-muted">{conclusionPerdida(datos.items)}</p>
            </>
          )
        }}
      </BloqueConsulta>
    </Tarjeta>
  )
}
