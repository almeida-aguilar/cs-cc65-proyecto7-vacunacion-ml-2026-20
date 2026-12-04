import { RotateCcw, Trash2 } from 'lucide-react'
import { useNombreTerritorio } from '../../api/consultas.ts'
import type { PeticionPersona } from '../../api/tipos.ts'
import { Boton } from '../../componentes/Boton.tsx'
import { MensajeVacio } from '../../componentes/EstadoConsulta.tsx'
import { Insignia } from '../../componentes/Insignia.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearHora, formatearProbabilidad } from '../../utilidades/formato.ts'
import {
  nivelRiesgo,
  TEXTO_ORIGEN,
  TEXTO_RIESGO,
  textoFabricante,
  textoSexo,
  textoZona,
  VARIANTE_RIESGO,
} from '../../utilidades/textos.ts'
import { MAXIMO_HISTORIAL, vaciarHistorial, type EntradaHistorial } from './historialSesion.ts'

interface PropiedadesHistorialSesion {
  correo: string
  entradas: EntradaHistorial[]
  alCargar: (peticion: PeticionPersona) => void
}

const CLASE_CELDA = 'border-b border-border px-3 py-2.5 align-middle'

/** Últimas predicciones hechas en esta pestaña por el usuario actual. */
export function HistorialSesion({ correo, entradas, alCargar }: PropiedadesHistorialSesion) {
  const nombreTerritorio = useNombreTerritorio()
  return (
    <Tarjeta
      titulo="Historial de esta sesión"
      subtitulo={`Tus últimas ${MAXIMO_HISTORIAL} consultas; se borran al cerrar la pestaña`}
      accion={
        entradas.length > 0 && (
          <Boton
            variante="fantasma"
            className="h-8 px-3 text-[13px]"
            icono={<Trash2 className="size-3.5" aria-hidden="true" />}
            onClick={() => vaciarHistorial(correo)}
          >
            Vaciar
          </Boton>
        )
      }
    >
      {entradas.length === 0 ? (
        <MensajeVacio>Todavía no calculaste ningún riesgo en esta sesión.</MensajeVacio>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-[13px]">
            <caption className="sr-only">Predicciones hechas en esta sesión, de la más reciente a la más antigua</caption>
            <thead>
              <tr className="bg-bg text-left text-[11.5px] font-medium text-muted">
                <th scope="col" className="rounded-l-[10px] px-3 py-2">Hora</th>
                <th scope="col" className="px-3 py-2">Territorio</th>
                <th scope="col" className="px-3 py-2">Persona</th>
                <th scope="col" className="px-3 py-2 text-right">Probabilidad</th>
                <th scope="col" className="px-3 py-2">Resultado</th>
                <th scope="col" className="px-3 py-2">Origen</th>
                <th scope="col" className="rounded-r-[10px] px-3 py-2">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {entradas.map((entrada) => {
                const { peticion } = entrada
                const nivel = nivelRiesgo(entrada.probabilidad, entrada.umbral)
                return (
                  <tr key={entrada.id}>
                    <td className={`${CLASE_CELDA} font-mono text-[12px] text-subtle`}>{formatearHora(entrada.fecha)}</td>
                    <td className={`${CLASE_CELDA} text-ink`}>
                      {nombreTerritorio(peticion.departamento, peticion.provincia, peticion.distrito)}
                    </td>
                    <td className={`${CLASE_CELDA} text-muted`}>
                      {peticion.edad} años · {textoSexo(peticion.sexo).toLowerCase()} · {textoZona(entrada.zona_rural)} ·{' '}
                      {textoFabricante(peticion.fabricante)}
                    </td>
                    <td className={`${CLASE_CELDA} text-right font-mono font-semibold text-ink`}>
                      {formatearProbabilidad(entrada.probabilidad)}
                    </td>
                    <td className={CLASE_CELDA}>
                      <Insignia variante={VARIANTE_RIESGO[nivel]}>{TEXTO_RIESGO[nivel]}</Insignia>
                    </td>
                    <td className={`${CLASE_CELDA} text-muted`}>{TEXTO_ORIGEN[entrada.origen]}</td>
                    <td className={`${CLASE_CELDA} text-right`}>
                      <Boton
                        variante="fantasma"
                        className="h-8 px-2.5 text-[12.5px]"
                        icono={<RotateCcw className="size-3.5" aria-hidden="true" />}
                        onClick={() => alCargar(peticion)}
                      >
                        Cargar
                        <span className="sr-only"> estos datos en el formulario</span>
                      </Boton>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Tarjeta>
  )
}
