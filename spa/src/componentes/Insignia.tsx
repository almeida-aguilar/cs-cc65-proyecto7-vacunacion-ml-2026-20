import type { ReactNode } from 'react'
import { unirClases } from './clases.ts'

export type VarianteInsignia = 'riesgo' | 'alerta' | 'ok' | 'neutra' | 'primaria' | 'rural' | 'urbana'

const CLASES_VARIANTE: Record<VarianteInsignia, string> = {
  riesgo: 'bg-risk-soft text-risk',
  alerta: 'bg-warn-soft text-warn',
  ok: 'bg-ok-soft text-ok',
  neutra: 'bg-transparent text-muted',
  primaria: 'bg-primary-soft text-primary',
  rural: 'bg-rural-soft text-rural',
  urbana: 'bg-urbana-soft text-urbana',
}

interface PropiedadesInsignia {
  variante?: VarianteInsignia
  /** Punto de color a la izquierda (activo por defecto, como en Figma). */
  conPunto?: boolean
  className?: string
  children: ReactNode
}

/** Etiqueta de estado («badge») con las variantes de 00_componentes. */
export function Insignia({ variante = 'neutra', conPunto = true, className, children }: PropiedadesInsignia) {
  return (
    <span
      className={unirClases(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[12px] font-medium whitespace-nowrap',
        CLASES_VARIANTE[variante],
        className,
      )}
    >
      {conPunto && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  )
}
