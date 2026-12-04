import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { unirClases } from './clases.ts'

export type VarianteBoton = 'primario' | 'secundario' | 'fantasma'

interface PropiedadesBoton extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBoton
  /** Ícono opcional a la izquierda del texto. */
  icono?: ReactNode
  anchoCompleto?: boolean
}

const CLASES_VARIANTE: Record<VarianteBoton, string> = {
  primario: 'bg-primary text-white hover:bg-[#095d54] disabled:bg-primary/60',
  secundario: 'border border-border bg-surface text-primary hover:bg-primary-soft disabled:text-subtle',
  fantasma: 'bg-transparent text-primary hover:bg-primary-soft disabled:text-subtle',
}

/** Botón de VacunaRisk con las tres variantes de 00_componentes. */
export function Boton({
  variante = 'primario',
  icono,
  anchoCompleto = false,
  className,
  children,
  type = 'button',
  ...resto
}: PropiedadesBoton) {
  return (
    <button
      type={type}
      className={unirClases(
        'inline-flex h-10 items-center justify-center gap-2 rounded-[10px] px-4 text-[14px] font-semibold transition-colors disabled:cursor-not-allowed',
        CLASES_VARIANTE[variante],
        anchoCompleto && 'w-full',
        className,
      )}
      {...resto}
    >
      {icono}
      {children}
    </button>
  )
}
