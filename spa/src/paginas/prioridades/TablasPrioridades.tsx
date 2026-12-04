import { useEtiquetasTerritorio } from '../../api/consultas.ts'
import type { RespuestaTerritorios } from '../../api/tipos.ts'
import { BarraHorizontal } from '../../componentes/BarraHorizontal.tsx'
import { Insignia } from '../../componentes/Insignia.tsx'
import { unirClases } from '../../componentes/clases.ts'
import { formatearEntero, formatearPorcentaje } from '../../utilidades/formato.ts'
import {
  aCentenas,
  compararConPromedio,
  grupoPrincipal,
  masRurales,
  TEXTO_COMPARACION,
  TEXTO_PRIORIDAD,
  VARIANTE_COMPARACION,
  VARIANTE_PRIORIDAD,
} from './criterios.ts'

const CLASE_ENCABEZADO = 'px-2.5 py-2 text-[11.5px] font-medium whitespace-nowrap text-muted'
const CLASE_CELDA = 'border-b border-border px-2.5 py-3.5 align-middle'

/** Tabla «Provincias rurales con mayor deserción» ordenada por personas por recuperar. */
export function TablaProvincias({ datos, filtrado }: { datos: RespuestaTerritorios; filtrado: boolean }) {
  const etiquetas = useEtiquetasTerritorio()
  const grupo = grupoPrincipal(datos.items)
  const nombreGrupo = grupo ? etiquetas(grupo.departamento).departamento : ''

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] border-collapse text-[13px]">
          <caption className="sr-only">Provincias rurales (con su departamento) ordenadas por personas que no volvieron por su 2.ª dosis</caption>
          <thead>
            <tr className="bg-bg text-left">
              <th scope="col" className={`${CLASE_ENCABEZADO} w-10 rounded-l-[10px]`}>#</th>
              <th scope="col" className={CLASE_ENCABEZADO}>Provincia</th>
              <th scope="col" className={`${CLASE_ENCABEZADO} text-right`}>Personas</th>
              <th scope="col" className={`${CLASE_ENCABEZADO} text-right`}>Tasa</th>
              <th scope="col" className={`${CLASE_ENCABEZADO} text-right`}>Por recuperar</th>
              <th scope="col" className={`${CLASE_ENCABEZADO} rounded-r-[10px]`}>Prioridad</th>
            </tr>
          </thead>
          <tbody>
            {datos.items.map((item, indice) => (
              <tr key={`${item.departamento}|${item.provincia}`}>
                <td className={`${CLASE_CELDA} text-muted`}>{indice + 1}</td>
                <th scope="row" className={`${CLASE_CELDA} text-left`}>
                  <span className="block font-semibold text-ink">{item.etiqueta}</span>
                  <span className="block text-[12px] font-normal text-muted">{etiquetas(item.departamento).departamento}</span>
                </th>
                <td className={`${CLASE_CELDA} text-right font-mono text-[12.5px] whitespace-nowrap text-ink`}>{formatearEntero(item.personas)}</td>
                <td className={`${CLASE_CELDA} text-right font-mono text-[12.5px] whitespace-nowrap text-ink`}>{formatearPorcentaje(item.tasa)}</td>
                <td className={`${CLASE_CELDA} text-right font-mono text-[12.5px] font-semibold text-ink`}>
                  {formatearEntero(item.por_recuperar)}
                </td>
                <td className={CLASE_CELDA}>
                  <Insignia variante={VARIANTE_PRIORIDAD[item.prioridad]}>{TEXTO_PRIORIDAD[item.prioridad]}</Insignia>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {grupo && (
        <p className="mt-4 rounded-[10px] bg-bg px-3.5 py-3 text-[12.5px] leading-[18px] text-ink">
          {filtrado ? `Estas ${grupo.provincias.length} provincias` : `Las ${grupo.provincias.length} provincias de ${nombreGrupo} de esta lista`}{' '}
          suman unas {formatearEntero(aCentenas(grupo.total))} personas que no volvieron por su 2.ª dosis: una sola ruta de
          brigada podría cubrirlas.
        </p>
      )}
    </>
  )
}

/** Lista «Distritos con mayor tasa» con barras. */
export function ListaDistritos({ datos }: { datos: RespuestaTerritorios }) {
  const etiquetas = useEtiquetasTerritorio()
  const maximo = Math.max(...datos.items.map((item) => item.tasa), 0.01) * 1.08
  return (
    <ol className="space-y-3.5">
      {datos.items.map((item) => {
        const nombres = etiquetas(item.departamento, item.provincia)
        return (
          <li
            key={`${item.departamento}|${item.provincia}|${item.distrito}`}
            className="grid grid-cols-[minmax(0,1fr)_64px_52px] items-center gap-3"
          >
            <div className="min-w-0">
              <p className="text-[13.5px] leading-[18px] text-ink">{item.etiqueta}</p>
              <p className="text-[11.5px] leading-[15px] text-subtle">
                {nombres.provincia}, {nombres.departamento} · {formatearEntero(item.personas)}
                <span className="sr-only"> personas con 1.ª dosis</span>
              </p>
            </div>
            <BarraHorizontal valor={item.tasa} maximo={maximo} color={item.tasa >= 0.38 ? 'bg-risk' : 'bg-rural'} />
            <span className="text-right font-mono text-[12.5px] font-semibold text-ink">{formatearPorcentaje(item.tasa)}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** Tabla «Departamentos más rurales» con la comparación frente al promedio nacional. */
export function TablaDepartamentos({ datos, resaltado }: { datos: RespuestaTerritorios; resaltado?: string }) {
  const filas = masRurales(datos.items)
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] border-collapse text-[13px]">
        <caption className="sr-only">Departamentos con mayor proporción de población rural y su deserción</caption>
        <thead>
          <tr className="bg-bg text-left">
            <th scope="col" className={`${CLASE_ENCABEZADO} rounded-l-[10px]`}>Departamento</th>
            <th scope="col" className={CLASE_ENCABEZADO}>Población rural</th>
            <th scope="col" className={`${CLASE_ENCABEZADO} text-right`}>Deserción</th>
            <th scope="col" className={`${CLASE_ENCABEZADO} rounded-r-[10px]`}>
              vs. {formatearPorcentaje(datos.promedio_nacional)} nacional
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((item) => {
            const comparacion = compararConPromedio(item.tasa, datos.promedio_nacional)
            const activo = item.departamento === resaltado
            return (
              <tr key={item.departamento} className={unirClases(activo && 'bg-primary-soft')} aria-current={activo || undefined}>
                <th scope="row" className={`${CLASE_CELDA} text-left font-semibold text-ink`}>{item.etiqueta}</th>
                <td className={CLASE_CELDA}>
                  <span className="flex items-center gap-3">
                    <span className="w-[72px] shrink-0">
                      <BarraHorizontal valor={item.pct_rural} maximo={1} color="bg-rural" />
                    </span>
                    <span className="font-mono text-[12.5px] whitespace-nowrap text-ink">{formatearPorcentaje(item.pct_rural)}</span>
                  </span>
                </td>
                <td className={`${CLASE_CELDA} text-right font-mono text-[12.5px] whitespace-nowrap text-ink`}>{formatearPorcentaje(item.tasa)}</td>
                <td className={CLASE_CELDA}>
                  <Insignia variante={VARIANTE_COMPARACION[comparacion]} className={comparacion === 'cerca' ? 'bg-bg' : undefined}>{TEXTO_COMPARACION[comparacion]}</Insignia>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
