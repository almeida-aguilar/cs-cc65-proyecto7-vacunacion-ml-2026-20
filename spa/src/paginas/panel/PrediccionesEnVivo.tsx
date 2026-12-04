import { Radio } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNombreTerritorio } from '../../api/consultas.ts'
import type { DatosPrediccionWs, EventoWs } from '../../api/tipos.ts'
import { BarraHorizontal } from '../../componentes/BarraHorizontal.tsx'
import { Insignia } from '../../componentes/Insignia.tsx'
import { MensajeVacio } from '../../componentes/EstadoConsulta.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearHora, formatearProbabilidad } from '../../utilidades/formato.ts'
import {
  COLOR_RIESGO,
  nivelRiesgo,
  TEXTO_RIESGO,
  textoFabricante,
  textoZona,
  VARIANTE_RIESGO,
} from '../../utilidades/textos.ts'
import { useEventoWs, useWs } from '../../ws/useWs.ts'

const MAXIMO_EVENTOS = 8

interface PrediccionRecibida {
  id: number
  fecha: string
  datos: DatosPrediccionWs
}

function Fila({ prediccion }: { prediccion: PrediccionRecibida }) {
  const nombreTerritorio = useNombreTerritorio()
  const { datos, fecha } = prediccion
  const nivel = nivelRiesgo(datos.probabilidad, datos.umbral)
  const persona = datos.persona
  const titulo = persona
    ? nombreTerritorio(persona.departamento, persona.provincia)
    : 'Predicción sin datos de la persona'
  const detalle = persona
    ? [
        `${persona.edad} ${persona.edad === 1 ? 'año' : 'años'}`,
        textoZona(persona.zona_rural),
        persona.fabricante === 'DESCONOCIDO' ? 'fabricante desconocido' : textoFabricante(persona.fabricante),
      ].join(' · ')
    : 'Enviada como vector numérico (POST /predict)'

  return (
    <li className="grid grid-cols-[58px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-border py-3 last:border-b-0 lg:grid-cols-[58px_minmax(0,1fr)_72px_auto]">
      <time dateTime={fecha} className="font-mono text-[12px] text-subtle">
        {formatearHora(fecha)}
      </time>
      <div className="min-w-0">
        <p className="text-[13.5px] leading-[18px] font-medium text-ink">{titulo}</p>
        <p className="text-[12px] text-muted">{detalle}</p>
      </div>
      <span className="hidden flex-col gap-1 lg:flex">
        <span className="text-right font-mono text-[12.5px] font-semibold text-ink">
          {formatearProbabilidad(datos.probabilidad)}
        </span>
        <BarraHorizontal valor={datos.probabilidad} maximo={1} color={COLOR_RIESGO[nivel]} alto="h-1.5" />
      </span>
      <span className="flex items-center gap-2 justify-self-end">
        <span className="font-mono text-[12.5px] font-semibold text-ink lg:hidden">
          {formatearProbabilidad(datos.probabilidad)}
        </span>
        <Insignia variante={VARIANTE_RIESGO[nivel]}>{TEXTO_RIESGO[nivel]}</Insignia>
      </span>
    </li>
  )
}

/** Últimas predicciones recibidas por el WebSocket compartido (evento `prediccion`). */
export function PrediccionesEnVivo() {
  const { estado } = useWs()
  const [recibidas, setRecibidas] = useState<PrediccionRecibida[]>([])
  const siguienteId = useRef(0)

  useEventoWs('prediccion', (evento: EventoWs<'prediccion'>) => {
    siguienteId.current += 1
    const nueva = { id: siguienteId.current, fecha: evento.fecha, datos: evento.datos }
    setRecibidas((anteriores) => [nueva, ...anteriores].slice(0, MAXIMO_EVENTOS))
  })

  const enVivo = estado === 'en_vivo'
  return (
    <Tarjeta
      titulo="Predicciones en tiempo real"
      subtitulo="Personas evaluadas en el simulador o por otros sistemas, a medida que llegan"
      accion={
        enVivo ? (
          <Insignia variante="ok">En vivo</Insignia>
        ) : (
          <Insignia variante="alerta">{estado === 'conectando' ? 'Conectando…' : 'Sin conexión · reintentando'}</Insignia>
        )
      }
    >
      {!enVivo && recibidas.length > 0 && (
        <p role="status" className="mb-2 text-[12px] text-muted">
          Se perdió la conexión en vivo; se muestran las últimas predicciones recibidas.
        </p>
      )}
      {recibidas.length === 0 ? (
        <MensajeVacio>
          {enVivo
            ? 'Esperando predicciones… Aparecerán aquí cuando alguien use el simulador de riesgo.'
            : 'Sin conexión en vivo por ahora. El resto del panel sigue funcionando; reintentamos automáticamente.'}
        </MensajeVacio>
      ) : (
        <ul aria-live="polite" aria-relevant="additions" aria-label="Últimas predicciones">
          {recibidas.map((prediccion) => (
            <Fila key={prediccion.id} prediccion={prediccion} />
          ))}
        </ul>
      )}
      <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-subtle">
        <Radio className="size-3.5" aria-hidden="true" />
        Probable deserción: probabilidad ≥ umbral · Vigilar: desde el 75 % del umbral · Completará: por debajo.
      </p>
    </Tarjeta>
  )
}
