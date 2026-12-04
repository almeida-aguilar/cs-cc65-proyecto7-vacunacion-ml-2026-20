import type { ReactNode } from 'react'
import { unirClases } from './clases.ts'

interface PropiedadesKpi {
  etiqueta: string
  valor: ReactNode
  nota?: ReactNode
  className?: string
}

/** Indicador: etiqueta, cifra grande y nota. */
export function Kpi({ etiqueta, valor, nota, className }: PropiedadesKpi) {
  return (
    <div className={unirClases('rounded-2xl border border-border bg-surface px-5 py-[18px]', className)}>
      <p className="text-[13px] font-medium text-muted">{etiqueta}</p>
      <p className="mt-1 text-[30px] leading-[1.15] font-extrabold tracking-[-0.6px] text-ink">{valor}</p>
      {nota && <p className="mt-1.5 text-[12px] text-subtle">{nota}</p>}
    </div>
  )
}
