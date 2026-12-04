import { useEtiquetasTerritorio } from '../../api/consultas.ts'
import type { ResumenImpacto, RespuestaTerritorios } from '../../api/tipos.ts'
import { MensajeVacio } from '../../componentes/EstadoConsulta.tsx'
import { unirClases } from '../../componentes/clases.ts'
import { formatearEntero, formatearPorcentaje } from '../../utilidades/formato.ts'
import { aCentenas, grupoPrincipal } from './criterios.ts'

interface Accion {
  titulo: string
  detalle: string
}

const COLORES_NUMERO = ['bg-risk-soft text-risk', 'bg-warn-soft text-warn', 'bg-urbana-soft text-urbana']

interface PropiedadesAccionesSugeridas {
  provincias?: RespuestaTerritorios
  resumen?: ResumenImpacto
}

/** Acciones derivadas de las tablas y del resumen de impacto. */
export function AccionesSugeridas({ provincias, resumen }: PropiedadesAccionesSugeridas) {
  const etiquetas = useEtiquetasTerritorio()
  const acciones: Accion[] = []

  const grupo = provincias ? (grupoPrincipal(provincias.items) ?? grupoPrincipal(provincias.items, 1)) : null
  if (grupo) {
    const departamento = etiquetas(grupo.departamento).departamento
    const nombres = grupo.provincias.map((provincia) => provincia.etiqueta)
    const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : nombres[0]
    acciones.push({
      titulo: `Ruta de brigada en ${departamento}`,
      detalle: `${lista}: ~${formatearEntero(aCentenas(grupo.total))} personas por recuperar.`,
    })
  }

  const escolares = resumen?.por_edad_zona.find((fila) => fila.grupo === '5-11')
  if (escolares) {
    const minimo = Math.min(escolares.tasa_urbana, escolares.tasa_rural)
    const maximo = Math.max(escolares.tasa_urbana, escolares.tasa_rural)
    acciones.push({
      titulo: 'Escuelas, niños de 5 a 11 años',
      detalle: `Entre ${formatearPorcentaje(minimo, 0)} y ${formatearPorcentaje(maximo, 0)} no completa su esquema, en zona urbana y rural.`,
    })
  }

  const desconocido = resumen?.por_fabricante.find((fila) => fila.fabricante === 'DESCONOCIDO')
  if (desconocido) {
    acciones.push({
      titulo: 'Completar el registro HIS',
      detalle: `${formatearPorcentaje(desconocido.tasa)} de deserción cuando el fabricante figura como desconocido.`,
    })
  }

  if (acciones.length === 0) return <MensajeVacio>Las acciones aparecerán cuando carguen los datos.</MensajeVacio>

  return (
    <ol className="space-y-5">
      {acciones.map((accion, indice) => (
        <li key={accion.titulo} className="flex gap-3.5">
          <span
            className={unirClases(
              'flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold',
              COLORES_NUMERO[indice % COLORES_NUMERO.length],
            )}
            aria-hidden="true"
          >
            {indice + 1}
          </span>
          <div>
            <p className="text-[14px] font-semibold text-ink">{accion.titulo}</p>
            <p className="mt-0.5 text-[12.5px] leading-[18px] text-muted">{accion.detalle}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}
