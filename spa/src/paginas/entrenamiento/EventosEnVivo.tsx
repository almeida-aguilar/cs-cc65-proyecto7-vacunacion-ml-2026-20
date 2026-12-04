import { useRef, useState } from 'react'
import type { EventoWs, TipoEventoWs } from '../../api/tipos.ts'
import { Consola, type LineaConsola } from '../../componentes/Consola.tsx'
import { Insignia } from '../../componentes/Insignia.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearEntero, formatearMs, formatearNumero, formatearSegundos } from '../../utilidades/formato.ts'
import { useEventoWs, useWs } from '../../ws/useWs.ts'

const MAXIMO_LINEAS = 100

type TipoConsola = Extract<TipoEventoWs, 'conectado' | 'inicio' | 'progreso' | 'fin' | 'error' | 'metricas'>

const CLASE_TIPO: Record<TipoConsola, string> = {
  conectado: 'text-ink',
  inicio: 'text-primary',
  progreso: 'text-urbana',
  fin: 'text-ok',
  error: 'text-risk',
  metricas: 'text-muted',
}

/** Resumen de una línea por tipo de evento. */
function detalle(evento: EventoWs): string {
  switch (evento.tipo) {
    case 'conectado':
    case 'metricas': {
      const datos = (evento as EventoWs<'metricas'>).datos
      const sanos = datos.nodos_detalle.filter((nodo) => nodo.estado === 'healthy').length
      const prefijo = evento.tipo === 'conectado' ? `${formatearEntero(datos.clientes_ws)} clientes en /ws · ` : ''
      return `${prefijo}p95 /predict ${formatearMs(datos.latencia.p95_ms)} · ${formatearEntero(datos.goroutines)} goroutines · ${sanos}/${datos.nodos_detalle.length} nodos healthy`
    }
    case 'inicio': {
      const ejecucion = (evento as EventoWs<'inicio'>).datos
      const { configuracion } = ejecucion
      return `${ejecucion.id} · ${ejecucion.nodos} nodos · ${configuracion.epocas} épocas · lote ${formatearEntero(configuracion.tamano_lote)} · tasa ${formatearNumero(configuracion.tasa_aprendizaje, 3)}`
    }
    case 'progreso': {
      const metrica = (evento as EventoWs<'progreso'>).datos
      const partes = [`época ${metrica.epoca}`, `pérdida ${formatearNumero(metrica.perdida, 4)}`]
      if (metrica.validacion) {
        partes.push(`val ${formatearNumero(metrica.validacion.perdida_log, 4)}`)
        if (metrica.validacion.auc > 0) partes.push(`AUC ${formatearNumero(metrica.validacion.auc, 4)}`)
      }
      partes.push(`${formatearEntero(metrica.duracion_ms)} ms`)
      return partes.join(' · ') + (metrica.es_mejor ? ' ★ mejor' : '')
    }
    case 'fin': {
      const { ejecucion, evaluacion } = (evento as EventoWs<'fin'>).datos
      return `${ejecucion.id} terminada · mejor época ${ejecucion.mejor_epoca} · ${formatearSegundos(ejecucion.segundos)} · sensibilidad ${formatearNumero(evaluacion.sensibilidad, 3)}`
    }
    case 'error': {
      const ejecucion = (evento as EventoWs<'error'>).datos
      return `${ejecucion.id} fallida: ${ejecucion.error ?? 'sin detalle'}`
    }
    default:
      return ''
  }
}

function hora(fecha: string): string {
  const instante = new Date(fecha)
  if (Number.isNaN(instante.getTime())) return '—'
  const dos = (valor: number) => String(valor).padStart(2, '0')
  return `${dos(instante.getHours())}:${dos(instante.getMinutes())}:${dos(instante.getSeconds())}.${String(instante.getMilliseconds()).padStart(3, '0')}`
}

/** Consola con los eventos del WebSocket relacionados con el entrenamiento (últimos 100). */
export function EventosEnVivo() {
  const { estado } = useWs()
  const [lineas, setLineas] = useState<LineaConsola[]>([])
  const siguienteId = useRef(0)

  const agregar = (evento: EventoWs) => {
    siguienteId.current += 1
    const tipo = evento.tipo as TipoConsola
    const linea: LineaConsola = {
      id: siguienteId.current,
      contenido: (
        <>
          <time dateTime={evento.fecha} className="text-subtle">
            {hora(evento.fecha)}
          </time>{' '}
          <span className={`inline-block w-[78px] font-semibold ${CLASE_TIPO[tipo]}`}>{tipo}</span>{' '}
          <span>{detalle(evento)}</span>
        </>
      ),
    }
    setLineas((anteriores) => [...anteriores, linea].slice(-MAXIMO_LINEAS))
  }

  useEventoWs('conectado', agregar)
  useEventoWs('inicio', agregar)
  useEventoWs('progreso', agregar)
  useEventoWs('fin', agregar)
  useEventoWs('error', agregar)
  useEventoWs('metricas', agregar)

  return (
    <Tarjeta
      titulo="Eventos en vivo"
      subtitulo="Mensajes del WebSocket /ws durante el entrenamiento (últimos 100)"
      accion={
        estado === 'en_vivo' ? (
          <Insignia variante="ok">En vivo</Insignia>
        ) : (
          <Insignia variante="alerta">{estado === 'conectando' ? 'Conectando…' : 'Sin conexión · reintentando'}</Insignia>
        )
      }
    >
      <Consola
        lineas={lineas}
        etiqueta="Eventos del WebSocket"
        alto="h-[300px]"
        vacio={
          estado === 'en_vivo'
            ? 'Esperando eventos… «metricas» llega cada 5 s; inicia un entrenamiento para ver «inicio», «progreso» y «fin».'
            : 'Sin conexión en vivo. Reintentamos automáticamente; lo ya recibido se conserva.'
        }
      />
    </Tarjeta>
  )
}
