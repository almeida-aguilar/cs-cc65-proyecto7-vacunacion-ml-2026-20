import { Fragment } from 'react'
import type { DetalleNodo } from '../../api/tipos.ts'
import { MensajeVacio } from '../../componentes/EstadoConsulta.tsx'
import { Insignia } from '../../componentes/Insignia.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearEntero, formatearHace, formatearHora, formatearMb } from '../../utilidades/formato.ts'
import { useAhora } from '../../utilidades/useAhora.ts'
import { TEXTO_ESTADO_NODO, VARIANTE_ESTADO_NODO } from '../admin/textosAdmin.ts'

/** Tabla de los nodos ML con su telemetría (GET /estado de cada nodo vía /metrics). */
export function TablaNodos({ nodos }: { nodos: DetalleNodo[] }) {
  const ahora = useAhora(1000)
  return (
    <Tarjeta
      titulo="Nodos de cómputo"
      subtitulo="Cada nodo entrena sobre su fragmento y devuelve gradientes al coordinador; la API los sondea cada 5 s"
    >
      {nodos.length === 0 ? (
        <MensajeVacio>La API no tiene nodos ML configurados (flag -nodos o variable NODOS).</MensajeVacio>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <caption className="sr-only">Estado de los nodos de cómputo</caption>
            <thead>
              <tr className="bg-bg text-[12px] text-muted">
                <th scope="col" className="rounded-l-[10px] px-3 py-2 font-semibold">Nodo</th>
                <th scope="col" className="px-3 py-2 font-semibold">Dirección</th>
                <th scope="col" className="px-3 py-2 font-semibold">Estado</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Filas del fragmento</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">CPU</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Memoria</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Goroutines</th>
                <th scope="col" className="rounded-r-[10px] px-3 py-2 text-right font-semibold">Último latido</th>
              </tr>
            </thead>
            <tbody>
              {nodos.map((nodo) => {
                const sinDatos = nodo.ultimo_latido === null
                const latido = nodo.ultimo_latido
                return (
                  <Fragment key={nodo.id + nodo.direccion}>
                    <tr className={nodo.error ? '' : 'border-b border-border last:border-b-0'}>
                      <td className="px-3 py-3 font-semibold text-ink">{nodo.id}</td>
                      <td className="px-3 py-3 font-mono text-[12.5px] text-ink">
                        tcp://{nodo.direccion}
                        {nodo.direccion_estado && (
                          <span className="block text-[11px] text-subtle">estado: http://{nodo.direccion_estado}</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <Insignia variante={VARIANTE_ESTADO_NODO[nodo.estado]}>{TEXTO_ESTADO_NODO[nodo.estado]}</Insignia>
                      </td>
                      <td className="px-3 py-3 text-right font-mono">{sinDatos ? '—' : formatearEntero(nodo.filas)}</td>
                      <td className="px-3 py-3 text-right font-mono">{sinDatos ? '—' : `${Math.round(nodo.cpu_pct)} %`}</td>
                      <td className="px-3 py-3 text-right font-mono">{sinDatos ? '—' : formatearMb(nodo.memoria_mb)}</td>
                      <td className="px-3 py-3 text-right font-mono">{sinDatos ? '—' : formatearEntero(nodo.goroutines)}</td>
                      <td className="px-3 py-3 text-right font-mono whitespace-nowrap">
                        {latido ? (
                          <time dateTime={latido} title={formatearHora(latido)}>
                            {formatearHace(ahora - new Date(latido).getTime())}
                          </time>
                        ) : (
                          'nunca'
                        )}
                      </td>
                    </tr>
                    {nodo.error && (
                      <tr className="border-b border-border last:border-b-0">
                        <td colSpan={8} className="px-3 pb-3">
                          <p className="rounded-lg bg-risk-soft px-3 py-2 font-mono text-[11.5px] break-all text-risk">
                            <span className="font-sans font-semibold">Error del último sondeo: </span>
                            {nodo.error}
                            {nodo.estado === 'caido' && latido && ' · se muestran los últimos datos que envió'}
                          </p>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Tarjeta>
  )
}
