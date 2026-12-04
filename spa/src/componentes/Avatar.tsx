import { unirClases } from './clases.ts'

interface PropiedadesAvatar {
  iniciales: string
  /** `claro` para el Topbar (primary-soft) y `oscuro` para el sidebar (primary). */
  tono?: 'claro' | 'oscuro'
  className?: string
}

/** Círculo con las iniciales del usuario. */
export function Avatar({ iniciales, tono = 'claro', className }: PropiedadesAvatar) {
  return (
    <span
      aria-hidden="true"
      className={unirClases(
        'inline-flex shrink-0 items-center justify-center rounded-full font-bold',
        tono === 'claro' ? 'size-9 bg-primary-soft text-[13px] text-primary' : 'size-8 bg-primary text-[12px] text-white',
        className,
      )}
    >
      {iniciales}
    </span>
  )
}
