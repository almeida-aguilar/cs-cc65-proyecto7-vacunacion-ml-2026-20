import { useTerritorios } from '../../api/consultas.ts'
import { BarraHorizontal } from '../../componentes/BarraHorizontal.tsx'
import { BloqueConsulta, Esqueleto } from '../../componentes/EstadoConsulta.tsx'
import { Insignia } from '../../componentes/Insignia.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearPorcentaje } from '../../utilidades/formato.ts'

const TASA_CRITICA = 0.1
const TASA_ALTA = 0.08
const DEPARTAMENTOS_VISIBLES = 10

function categoria(tasa: number) {
  if (tasa >= TASA_CRITICA) return { texto: 'crítico', color: 'bg-risk', clase: 'text-risk' }
  if (tasa >= TASA_ALTA) return { texto: 'alto', color: 'bg-rural', clase: 'text-rural' }
  return { texto: '', color: 'bg-chart', clase: 'text-muted' }
}

/** Barras de los 10 departamentos con mayor deserción y marca del promedio nacional. */
export function DesercionDepartamentos() {
  const consulta = useTerritorios({ nivel: 'departamento', orden: 'tasa', limite: DEPARTAMENTOS_VISIBLES })
  const promedio = consulta.data?.promedio_nacional

  return (
    <Tarjeta
      titulo="Deserción por departamento"
      subtitulo={
        promedio === undefined
          ? `Los ${DEPARTAMENTOS_VISIBLES} departamentos con mayor deserción`
          : `Los ${DEPARTAMENTOS_VISIBLES} con mayor deserción · la marca negra es el promedio nacional (${formatearPorcentaje(promedio)})`
      }
    >
      <BloqueConsulta
        consulta={consulta}
        esqueleto={<Esqueleto filas={10} alto="h-4" />}
        esVacio={(datos) => datos.items.length === 0}
        mensajeVacio="Todavía no hay departamentos con datos."
      >
        {(datos) => {
          const maximo = Math.max(...datos.items.map((item) => item.tasa), datos.promedio_nacional * 1.5) * 1.08
          return (
            <>
              <ol className="space-y-2.5">
                {datos.items.map((item) => {
                  const { texto, color, clase } = categoria(item.tasa)
                  return (
                    <li
                      key={item.departamento}
                      className="grid grid-cols-[minmax(96px,128px)_minmax(0,1fr)_56px_52px] items-center gap-3 text-[13px]"
                    >
                      <span className="truncate text-ink">{item.etiqueta}</span>
                      <BarraHorizontal
                        valor={item.tasa}
                        maximo={maximo}
                        color={color}
                        marca={datos.promedio_nacional}
                        textoMarca={`Promedio nacional ${formatearPorcentaje(datos.promedio_nacional)}`}
                      />
                      <span className="text-right font-mono text-[12.5px] font-semibold text-ink">
                        {formatearPorcentaje(item.tasa)}
                      </span>
                      <span className={`text-[11px] font-medium ${clase}`}>{texto}</span>
                    </li>
                  )
                })}
              </ol>
              <div className="mt-5 flex flex-wrap gap-2">
                <Insignia variante="riesgo">≥ 10 % · crítico</Insignia>
                <Insignia variante="rural">8–10 % · alto</Insignia>
              </div>
            </>
          )
        }}
      </BloqueConsulta>
    </Tarjeta>
  )
}
