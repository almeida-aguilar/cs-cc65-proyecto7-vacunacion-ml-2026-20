import { useEtiquetasTerritorio } from '../../api/consultas.ts'
import type { Factor, RespuestaPrediccionPersona } from '../../api/tipos.ts'
import { Insignia } from '../../componentes/Insignia.tsx'
import { Medidor } from '../../componentes/Medidor.tsx'
import { unirClases } from '../../componentes/clases.ts'
import { formatearMs, formatearNumero, formatearProbabilidad } from '../../utilidades/formato.ts'
import { nivelRiesgo, TEXTO_ORIGEN, TEXTO_RIESGO, VARIANTE_RIESGO, type NivelRiesgo } from '../../utilidades/textos.ts'

const COLOR_ARCO: Record<NivelRiesgo, string> = {
  desercion: 'stroke-risk',
  vigilar: 'stroke-warn',
  completara: 'stroke-ok',
}

const CLASE_SUGERENCIA: Record<NivelRiesgo, string> = {
  desercion: 'bg-risk-soft text-ink',
  vigilar: 'bg-warn-soft text-ink',
  completara: 'bg-ok-soft text-ink',
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-bg px-3 py-2.5">
      <dt className="text-[11.5px] text-muted">{etiqueta}</dt>
      <dd className="mt-0.5 truncate font-mono text-[13.5px] font-semibold text-ink">{valor}</dd>
    </div>
  )
}

function Factores({ factores }: { factores: Factor[] }) {
  if (factores.length === 0) return null
  const maximo = Math.max(...factores.map((factor) => Math.abs(factor.aporte)), 0.01)
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-[14px] font-bold text-ink">Qué pesó más en este resultado</h3>
      <p className="mt-0.5 text-[12px] text-muted">
        Los 5 datos con mayor influencia. Hacia la derecha suben el riesgo; hacia la izquierda lo bajan.
      </p>
      <ul className="mt-3 space-y-2.5">
        {factores.map((factor) => {
          const sube = factor.aporte > 0
          const ancho = `${(Math.abs(factor.aporte) / maximo) * 50}%`
          return (
            <li
              key={factor.variable}
              className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_96px] items-center gap-3 text-[13px]"
            >
              <span className="text-ink">{factor.etiqueta}</span>
              <span className="relative h-2 rounded-full bg-bg" aria-hidden="true">
                <span className="absolute top-[-3px] bottom-[-3px] left-1/2 w-px bg-subtle" />
                <span
                  className={unirClases('absolute top-0 h-full rounded-full', sube ? 'left-1/2 bg-risk' : 'right-1/2 bg-ok')}
                  style={{ width: ancho }}
                />
              </span>
              <span className={unirClases('text-right text-[12px]', sube ? 'text-risk' : 'text-ok')}>
                <span className="font-mono font-semibold">
                  {sube ? '+' : '−'}
                  {formatearNumero(Math.abs(factor.aporte), 2)}
                </span>{' '}
                {sube ? 'sube' : 'baja'}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Medidor, clase, explicación, datos técnicos, sugerencia y factores de la predicción. */
export function ResultadoPrediccion({ resultado }: { resultado: RespuestaPrediccionPersona }) {
  const etiquetas = useEtiquetasTerritorio()
  const { probabilidad, umbral, clase, persona } = resultado
  const nivel = nivelRiesgo(probabilidad, umbral)
  const provincia = etiquetas(persona.departamento, persona.provincia).provincia ?? persona.provincia
  const supera = probabilidad >= umbral

  const sugerencia: Record<NivelRiesgo, string> = {
    desercion: `Sugerencia: incluir en la ruta de la brigada móvil de ${provincia} y recordarle la cita antes de la fecha de su 2.ª dosis.`,
    vigilar: 'Sugerencia: programar una llamada o un mensaje de recordatorio antes de la fecha de su 2.ª dosis.',
    completara: 'Sin acción prioritaria: basta con el seguimiento habitual del establecimiento.',
  }

  return (
    <div>
      <div className="grid items-center gap-6 sm:grid-cols-[minmax(170px,210px)_minmax(0,1fr)]">
        <Medidor valor={probabilidad} umbral={umbral} colorArco={COLOR_ARCO[nivel]} />
        <div className="min-w-0">
          <Insignia variante={VARIANTE_RIESGO[nivel]}>
            {TEXTO_RIESGO[nivel]} · clase {clase}
          </Insignia>
          <p className="mt-3 text-[14px] leading-[21px] text-ink">
            La probabilidad ({formatearProbabilidad(probabilidad)}) {supera ? 'supera' : 'no alcanza'} el umbral de{' '}
            {formatearProbabilidad(umbral)}, elegido para detectar al menos al 80 % de quienes desertan.
          </p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-2">
        <Dato etiqueta="Latencia" valor={formatearMs(resultado.latencia_ms)} />
        <Dato etiqueta="Origen" valor={TEXTO_ORIGEN[resultado.origen]} />
        <Dato etiqueta="Modelo" valor={resultado.ejecucion_id || '—'} />
      </dl>
      <p className={unirClases('mt-3 rounded-[10px] px-3.5 py-2.5 text-[13px] leading-[19px]', CLASE_SUGERENCIA[nivel])}>
        {sugerencia[nivel]}
      </p>
      <Factores factores={resultado.factores} />
    </div>
  )
}
