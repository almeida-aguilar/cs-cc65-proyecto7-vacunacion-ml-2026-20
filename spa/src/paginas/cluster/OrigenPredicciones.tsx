import type { InfoApi } from '../../api/tipos.ts'
import { BarraHorizontal } from '../../componentes/BarraHorizontal.tsx'
import { MensajeVacio } from '../../componentes/EstadoConsulta.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { formatearEntero, formatearPorcentaje } from '../../utilidades/formato.ts'

/** De dónde salió cada respuesta de /predict: caché Redis, cálculo en memoria o MongoDB. */
export function OrigenPredicciones({ api }: { api: InfoApi }) {
  const filas = [
    { etiqueta: 'Caché Redis', valor: api.origenes.cache, color: 'bg-risk' },
    { etiqueta: 'Cálculo', valor: api.origenes.calculadas, color: 'bg-primary' },
    { etiqueta: 'MongoDB', valor: api.origenes.mongo, color: 'bg-ok' },
  ]
  const total = filas.reduce((suma, fila) => suma + fila.valor, 0)
  const maximo = Math.max(...filas.map((fila) => fila.valor), 1)

  return (
    <Tarjeta
      titulo="Origen de las predicciones"
      subtitulo={`Dónde se resolvió cada consulta a /predict desde que arrancó la API (${formatearEntero(total)} en total)`}
    >
      {total === 0 ? (
        <MensajeVacio>Aún no hay predicciones. Usa el simulador de riesgo para generar algunas.</MensajeVacio>
      ) : (
        <ul className="space-y-3">
          {filas.map((fila) => (
            <li key={fila.etiqueta} className="grid grid-cols-[96px_minmax(0,1fr)_auto] items-center gap-3 text-[13px]">
              <span className="text-ink">{fila.etiqueta}</span>
              <BarraHorizontal valor={fila.valor} maximo={maximo} color={fila.color} />
              <span className="text-right font-mono font-semibold text-ink">
                {formatearEntero(fila.valor)}{' '}
                <span className="font-normal text-subtle">({formatearPorcentaje(fila.valor / total, 0)})</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-[12px] text-muted">
        {api.cache_activa
          ? 'Redis responde primero; si la clave expiró se busca en MongoDB y, si no existe, se calcula con el modelo en memoria.'
          : 'La caché Redis no está configurada: cada predicción se busca en MongoDB o se calcula con el modelo en memoria.'}
      </p>
    </Tarjeta>
  )
}
