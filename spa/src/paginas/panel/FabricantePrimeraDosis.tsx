import { useResumenImpacto } from '../../api/consultas.ts'
import type { ResumenImpacto } from '../../api/tipos.ts'
import { BarraHorizontal } from '../../componentes/BarraHorizontal.tsx'
import { BloqueConsulta, Esqueleto } from '../../componentes/EstadoConsulta.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearEntero, formatearMillones, formatearPorcentaje } from '../../utilidades/formato.ts'
import { textoFabricante } from '../../utilidades/textos.ts'

/** Por debajo de estas personas la tasa de un fabricante es poco fiable. */
const PERSONAS_MINIMAS_FIABLES = 10_000

function colorTasa(tasa: number): string {
  if (tasa >= 0.5) return 'bg-risk'
  if (tasa >= 0.1) return 'bg-rural'
  return 'bg-chart'
}

function Notas({ datos }: { datos: ResumenImpacto }) {
  const desconocido = datos.por_fabricante.find((fila) => fila.fabricante === 'DESCONOCIDO')
  const pocos = datos.por_fabricante.filter((fila) => fila.personas < PERSONAS_MINIMAS_FIABLES)
  if (!desconocido && pocos.length === 0) return null
  const desertoresDesconocido = desconocido ? desconocido.personas * desconocido.tasa : 0
  return (
    <div className="mt-5 rounded-[10px] bg-warn-soft px-4 py-3 text-[12.5px] leading-[18px] text-ink">
      {desconocido && datos.desertores > 0 && (
        <p>
          «Desconocido» concentra el {formatearPorcentaje(desertoresDesconocido / datos.desertores, 0)} de los desertores (
          {formatearMillones(desertoresDesconocido)} de personas): falta registrar el fabricante en el HIS.
        </p>
      )}
      {pocos.map((fila) => (
        <p key={fila.fabricante} className="mt-1 text-muted">
          {textoFabricante(fila.fabricante)}: solo {formatearEntero(fila.personas)} personas, interpretar con cautela.
        </p>
      ))}
    </div>
  )
}

/** Tasa de deserción según la vacuna de la 1.ª dosis. */
export function FabricantePrimeraDosis() {
  const consulta = useResumenImpacto()
  return (
    <Tarjeta titulo="Fabricante de la 1.ª dosis" subtitulo="Tasa de deserción según la vacuna recibida">
      <BloqueConsulta
        consulta={consulta}
        esqueleto={<Esqueleto filas={5} alto="h-4" />}
        esVacio={(datos) => datos.por_fabricante.length === 0}
        mensajeVacio="No hay datos por fabricante."
      >
        {(datos) => {
          const filas = [...datos.por_fabricante].sort((a, b) => b.tasa - a.tasa)
          const maximo = Math.max(...filas.map((fila) => fila.tasa)) * 1.05
          return (
            <>
              <ul className="space-y-2.5">
                {filas.map((fila) => (
                  <li
                    key={fila.fabricante}
                    className="grid grid-cols-[96px_minmax(0,1fr)_56px] items-center gap-3 text-[13px]"
                    title={`${formatearEntero(fila.personas)} personas`}
                  >
                    <span className="truncate text-ink">{textoFabricante(fila.fabricante)}</span>
                    <BarraHorizontal valor={fila.tasa} maximo={maximo} color={colorTasa(fila.tasa)} />
                    <span className="text-right font-mono text-[12.5px] font-semibold text-ink">
                      {formatearPorcentaje(fila.tasa)}
                    </span>
                  </li>
                ))}
              </ul>
              <Notas datos={datos} />
            </>
          )
        }}
      </BloqueConsulta>
    </Tarjeta>
  )
}
