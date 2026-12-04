import { useEtiquetasTerritorio } from '../../api/consultas.ts'
import type { RespuestaPrediccionPersona } from '../../api/tipos.ts'
import { BarraHorizontal } from '../../componentes/BarraHorizontal.tsx'
import { formatearEntero, formatearPorcentaje, ordinal } from '../../utilidades/formato.ts'

/** Tasas observadas del distrito, la provincia, el departamento y el país. */
export function ContextoZona({ resultado }: { resultado: RespuestaPrediccionPersona }) {
  const etiquetas = useEtiquetasTerritorio()
  const { persona, contexto } = resultado
  const { departamento, provincia, distrito } = etiquetas(persona.departamento, persona.provincia, persona.distrito)

  const filas = [
    { clave: 'distrito', etiqueta: `Distrito ${distrito}`, tasa: contexto.distrito.tasa, color: 'bg-risk' },
    { clave: 'provincia', etiqueta: `Provincia ${provincia}`, tasa: contexto.provincia.tasa, color: 'bg-rural' },
    { clave: 'departamento', etiqueta: `Departamento ${departamento}`, tasa: contexto.departamento.tasa, color: 'bg-warn' },
    { clave: 'nacional', etiqueta: 'Promedio nacional', tasa: contexto.nacional.tasa, color: 'bg-chart' },
  ]
  const maximo = Math.max(...filas.map((fila) => fila.tasa), 0.01) * 1.12
  const ranking = contexto.distrito.ranking_nacional
  const personas = contexto.distrito.personas
  const textoPersonas = personas === undefined ? '' : `${formatearEntero(personas)} personas con 1.ª dosis`
  let nota = ''
  if (ranking !== undefined) {
    nota = `${distrito} es el ${ordinal(ranking)} distrito con mayor deserción del país${textoPersonas ? ` (${textoPersonas})` : ''}.`
  } else if (textoPersonas) {
    nota = `${distrito}: ${textoPersonas}.`
  }

  return (
    <>
      <ul className="space-y-3">
        {filas.map((fila) => (
          <li key={fila.clave} className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)_60px] items-center gap-4 text-[13px]">
            <span className="text-ink">{fila.etiqueta}</span>
            <BarraHorizontal valor={fila.tasa} maximo={maximo} color={fila.color} />
            <span className="text-right font-mono text-[12.5px] font-semibold text-ink">{formatearPorcentaje(fila.tasa)}</span>
          </li>
        ))}
      </ul>
      {nota && <p className="mt-4 text-[12px] text-muted">{nota}</p>}
    </>
  )
}
