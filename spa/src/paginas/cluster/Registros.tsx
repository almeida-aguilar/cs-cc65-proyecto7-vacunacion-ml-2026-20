import { useRef, useState } from 'react'
import { useLogs } from '../../api/consultas.ts'
import type { EventoWs, RegistroLog } from '../../api/tipos.ts'
import { Consola, type LineaConsola } from '../../componentes/Consola.tsx'
import { Esqueleto, MensajeError } from '../../componentes/EstadoConsulta.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearHora } from '../../utilidades/formato.ts'
import { useEventoWs } from '../../ws/useWs.ts'

const MAXIMO_LINEAS = 200
/** Una línea que llega por WebSocket y ya vino en GET /admin/logs se descarta si su hora difiere menos que esto. */
const VENTANA_DUPLICADO_MS = 3000

const CLASE_ORIGEN: Record<string, string> = {
  api: 'text-acento',
  cluster: 'text-warn',
}

interface LineaRegistro extends RegistroLog {
  id: number
}

function esDuplicada(linea: RegistroLog, previas: RegistroLog[]): boolean {
  const instante = new Date(linea.fecha).getTime()
  return previas.some(
    (previa) =>
      previa.origen === linea.origen &&
      previa.mensaje === linea.mensaje &&
      Math.abs(new Date(previa.fecha).getTime() - instante) < VENTANA_DUPLICADO_MS,
  )
}

/** Últimas líneas del registro de la API (GET /admin/logs) más las nuevas del evento `log`. */
export function Registros() {
  const consulta = useLogs()
  const [nuevas, setNuevas] = useState<LineaRegistro[]>([])
  const siguienteId = useRef(0)

  useEventoWs('log', (evento: EventoWs<'log'>) => {
    siguienteId.current += 1
    const linea: LineaRegistro = { id: siguienteId.current, fecha: evento.fecha, ...evento.datos }
    setNuevas((anteriores) => [...anteriores, linea].slice(-MAXIMO_LINEAS))
  })

  const iniciales = consulta.data?.items ?? []
  const recientesIniciales = iniciales.slice(-10)
  const todas: LineaRegistro[] = [
    ...iniciales.map((linea, indice) => ({ ...linea, id: -(iniciales.length - indice) })),
    ...nuevas.filter((linea) => !esDuplicada(linea, recientesIniciales)),
  ].slice(-MAXIMO_LINEAS)

  const lineas: LineaConsola[] = todas.map((linea) => ({
    id: linea.id,
    contenido: (
      <>
        <time dateTime={linea.fecha} className="text-sidebar-muted">
          {formatearHora(linea.fecha)}
        </time>{' '}
        <span className={CLASE_ORIGEN[linea.origen] ?? 'text-sidebar-ink'}>[{linea.origen}]</span> {linea.mensaje}
      </>
    ),
  }))

  return (
    <Tarjeta titulo="Registros" subtitulo="Últimas líneas de la API (GET /admin/logs) y las nuevas en vivo (evento «log»)">
      {consulta.isError && consulta.data === undefined ? (
        <MensajeError causa={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : consulta.isPending ? (
        <Esqueleto filas={5} />
      ) : (
        <Consola lineas={lineas} etiqueta="Registros de la API" tema="oscuro" alto="h-[260px]" vacio="La API aún no escribió registros." />
      )}
    </Tarjeta>
  )
}
