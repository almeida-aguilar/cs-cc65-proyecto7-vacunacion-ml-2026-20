import { useResumenImpacto } from '../../api/consultas.ts'
import type { ResumenImpacto } from '../../api/tipos.ts'
import { BloqueConsulta, Esqueleto } from '../../componentes/EstadoConsulta.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { unirClases } from '../../componentes/clases.ts'
import { formatearNumero, formatearPorcentaje, formatearRazon } from '../../utilidades/formato.ts'

/** Desde esta razón rural ÷ urbana se resalta la fila. */
const RAZON_DESTACADA = 1.2
const GRUPOS_NINOS = ['0-4', '5-11']

function textoGrupo(grupo: string): string {
  return grupo.replace('-', '–')
}

/** Resumen en lenguaje llano de la tabla. */
function conclusion(filas: ResumenImpacto['por_edad_zona']): string {
  const mayores = filas.filter((fila) => !GRUPOS_NINOS.includes(fila.grupo))
  const ninos = filas.filter((fila) => GRUPOS_NINOS.includes(fila.grupo))
  const partes: string[] = []
  if (mayores.length > 0) {
    const razones = mayores.map((fila) => fila.razon)
    partes.push(
      `Desde los 12 años, la zona rural deserta entre ${formatearNumero(Math.min(...razones), 1)} y ${formatearNumero(Math.max(...razones), 1)} veces más que la urbana.`,
    )
  }
  if (ninos.length > 0 && ninos.every((fila) => Math.min(fila.tasa_rural, fila.tasa_urbana) >= 0.15)) {
    partes.push('En niños de 0 a 11 años la deserción es alta en ambas zonas.')
  }
  return partes.join(' ')
}

/** Tabla de tasas por grupo de edad en zona urbana y rural con su razón. */
export function RuralUrbanoEdad() {
  const consulta = useResumenImpacto()
  return (
    <Tarjeta titulo="Rural vs. urbano por edad" subtitulo="Tasa de deserción de la 2.ª dosis por grupo de edad">
      <BloqueConsulta
        consulta={consulta}
        esqueleto={<Esqueleto filas={9} alto="h-6" />}
        esVacio={(datos) => datos.por_edad_zona.length === 0}
        mensajeVacio="No hay datos por grupo de edad."
      >
        {(datos) => (
          <>
            <table className="w-full border-separate border-spacing-x-1.5 border-spacing-y-1 text-[13px]">
              <caption className="sr-only">Deserción por grupo de edad y zona, y cuántas veces es mayor en zona rural</caption>
              <thead>
                <tr className="text-[11.5px] font-medium">
                  <th scope="col" className="pb-1 text-left text-muted">Edad</th>
                  <th scope="col" className="pb-1 text-center text-urbana">Urbana</th>
                  <th scope="col" className="pb-1 text-center text-rural">Rural</th>
                  <th scope="col" className="pb-1 text-right text-muted">Rural ÷ urbana</th>
                </tr>
              </thead>
              <tbody>
                {datos.por_edad_zona.map((fila) => {
                  const destacada = fila.razon >= RAZON_DESTACADA
                  return (
                    <tr key={fila.grupo}>
                      <th scope="row" className="py-0.5 text-left font-medium text-ink">{textoGrupo(fila.grupo)}</th>
                      <td className="rounded-md bg-urbana py-1.5 text-center font-mono text-[12px] font-semibold text-white">
                        {formatearPorcentaje(fila.tasa_urbana)}
                      </td>
                      <td className="rounded-md bg-rural py-1.5 text-center font-mono text-[12px] font-semibold text-white">
                        {formatearPorcentaje(fila.tasa_rural)}
                      </td>
                      <td
                        className={unirClases(
                          'text-right font-mono text-[12px]',
                          destacada ? 'font-semibold text-risk' : 'text-muted',
                        )}
                      >
                        {formatearRazon(fila.razon)}
                        {destacada && <span className="sr-only"> (mayor en zona rural)</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="mt-4 text-[12px] leading-[18px] text-muted">{conclusion(datos.por_edad_zona)}</p>
          </>
        )}
      </BloqueConsulta>
    </Tarjeta>
  )
}
