import { unirClases } from './clases.ts'

interface PropiedadesLogo {
  /** Muestra el nombre y el subtítulo junto al ícono. */
  conTexto?: boolean
  className?: string
}

/** Marca de VacunaRisk: cuadrado redondeado con una dosis aplicada y la siguiente pendiente. */
export function Logo({ conTexto = true, className }: PropiedadesLogo) {
  return (
    <div className={unirClases('flex items-center gap-3', className)}>
      <svg viewBox="0 0 34 34" className="size-[34px] shrink-0" aria-hidden="true">
        <rect width="34" height="34" rx="9" className="fill-acento" />
        <circle cx="13" cy="17" r="5" fill="#ffffff" />
        <circle cx="22.5" cy="12.5" r="1.9" fill="#ffffff" />
        <circle cx="25.5" cy="17" r="1.9" fill="#ffffff" />
        <circle cx="22.5" cy="21.5" r="1.9" fill="#ffffff" />
      </svg>
      {conTexto && (
        <div className="leading-tight">
          <p className="text-[16px] font-bold tracking-[-0.2px] text-white">VacunaRisk</p>
          <p className="text-[11px] text-sidebar-muted">Seguimiento de 2.ª dosis</p>
        </div>
      )}
    </div>
  )
}
