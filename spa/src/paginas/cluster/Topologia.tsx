import type { ReactNode } from 'react'
import type { RespuestaMetricas } from '../../api/tipos.ts'
import { BarraHorizontal } from '../../componentes/BarraHorizontal.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { unirClases } from '../../componentes/clases.ts'
import { formatearEntero } from '../../utilidades/formato.ts'
import { TEXTO_CORTO_ESTADO_NODO } from '../admin/textosAdmin.ts'

type Tono = 'primario' | 'ok' | 'caido' | 'neutro' | 'claro'

const CLASES_TONO: Record<Tono, string> = {
  primario: 'border-primary bg-primary text-white',
  ok: 'border-primary bg-surface text-ink',
  caido: 'border-risk bg-risk-soft text-ink',
  neutro: 'border-dashed border-subtle bg-surface text-ink',
  claro: 'border-urbana bg-urbana-soft text-ink',
}

function Caja({ titulo, detalle, tono, children }: { titulo: string; detalle: string; tono: Tono; children?: ReactNode }) {
  return (
    <div className={unirClases('w-full rounded-xl border-[1.5px] px-3 py-2.5', CLASES_TONO[tono])}>
      <p className="text-[13.5px] font-bold">{titulo}</p>
      <p className={unirClases('font-mono text-[11px]', tono === 'primario' ? 'text-white/80' : 'text-muted')}>{detalle}</p>
      {children}
    </div>
  )
}

/** Conector horizontal con su etiqueta (protocolo). */
function Conector({ etiqueta }: { etiqueta: string }) {
  return (
    <div className="flex min-w-[64px] flex-1 flex-col items-center justify-center px-1" aria-hidden="true">
      <span className="mb-0.5 text-center text-[10.5px] leading-tight font-medium text-muted">{etiqueta}</span>
      <span className="h-[1.5px] w-full bg-subtle" />
    </div>
  )
}

function Estado({ texto, malo }: { texto: string; malo?: boolean }) {
  return <p className={unirClases('mt-1 text-[11px] font-semibold', malo ? 'text-risk' : 'text-ok')}>{texto}</p>
}

/**
 * Topología SPA → API → nodos y API → MongoDB/Redis. El estado de cada nodo
 * sale de `cluster.nodos_detalle` y el de la caché de `api.cache_activa`; la
 * API no informa el estado de MongoDB, así que solo se muestra cuántas
 * predicciones se leyeron de allí.
 */
export function Topologia({ metricas }: { metricas: RespuestaMetricas }) {
  const { nodos_detalle: nodos } = metricas.cluster
  const { api } = metricas
  const resumen = [
    `API con ${nodos.length} nodos:`,
    ...nodos.map((nodo) => `${nodo.id} ${TEXTO_CORTO_ESTADO_NODO[nodo.estado]}`),
    api.cache_activa ? 'caché Redis activa' : 'sin caché Redis',
  ].join(' ')

  return (
    <Tarjeta titulo="Topología del sistema" subtitulo="Componentes y cómo se comunican; estados tomados de GET /metrics">
      <p className="sr-only">{resumen}</p>
      <div className="overflow-x-auto" aria-hidden="true">
        <div className="flex min-w-[500px] items-center">
          <div className="w-[76px] shrink-0">
            <Caja titulo="SPA" detalle="React" tono="claro" />
          </div>
          <Conector etiqueta="HTTP / WS" />
          <div className="w-[128px] shrink-0">
            <Caja titulo="API" detalle={`Go · ${api.cpus} CPUs`} tono="primario">
              <p className="mt-1 text-[11px] text-white/80">
                {formatearEntero(api.clientes_ws)} {api.clientes_ws === 1 ? 'cliente' : 'clientes'} en /ws
              </p>
            </Caja>
          </div>
          <span className="h-[1.5px] w-4 shrink-0 bg-subtle" />
          <div className="flex min-w-0 flex-[2] flex-col gap-3 border-l-[1.5px] border-subtle py-1">
            <div className="flex items-center">
              <Conector etiqueta="TCP · gradientes" />
              <div className="flex w-[150px] shrink-0 flex-col gap-2">
                {nodos.length === 0 && <Caja titulo="Sin nodos" detalle="flag -nodos vacío" tono="neutro" />}
                {nodos.map((nodo) => (
                  <Caja
                    key={nodo.id}
                    titulo={nodo.id}
                    detalle={nodo.direccion}
                    tono={nodo.estado === 'healthy' ? 'ok' : nodo.estado === 'caido' ? 'caido' : 'neutro'}
                  >
                    {nodo.estado === 'healthy' ? (
                      <div className="mt-1.5 flex items-center gap-2">
                        <BarraHorizontal valor={nodo.cpu_pct} maximo={100} alto="h-1.5" />
                        <span className="shrink-0 font-mono text-[10.5px] text-muted">CPU {Math.round(nodo.cpu_pct)} %</span>
                      </div>
                    ) : (
                      <Estado texto={nodo.estado === 'caido' ? 'Caído: no responde' : 'Sin datos todavía'} malo={nodo.estado === 'caido'} />
                    )}
                  </Caja>
                ))}
              </div>
            </div>
            <div className="flex items-center">
              <Conector etiqueta="guarda / caché" />
              <div className="flex w-[150px] shrink-0 flex-col gap-2">
                <Caja titulo="MongoDB" detalle="historial" tono="ok">
                  <p className="mt-1 text-[11px] text-muted">
                    Estado no informado · {formatearEntero(api.origenes.mongo)} lecturas
                  </p>
                </Caja>
                <Caja titulo="Redis" detalle="caché" tono={api.cache_activa ? 'ok' : 'neutro'}>
                  {api.cache_activa ? (
                    <Estado texto="Caché activa" />
                  ) : (
                    <p className="mt-1 text-[11px] font-semibold text-muted">Sin caché configurada</p>
                  )}
                </Caja>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Tarjeta>
  )
}
