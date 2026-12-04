import type { HTMLAttributes, ReactNode } from 'react'
import { unirClases } from './clases.ts'

interface PropiedadesTarjeta extends HTMLAttributes<HTMLElement> {
  titulo?: ReactNode
  subtitulo?: ReactNode
  /** Contenido a la derecha del encabezado (botón, insignia…). */
  accion?: ReactNode
}

/** Contenedor blanco con borde y radio de 16 px. */
export function Tarjeta({ titulo, subtitulo, accion, className, children, ...resto }: PropiedadesTarjeta) {
  return (
    <section className={unirClases('rounded-2xl border border-border bg-surface p-5', className)} {...resto}>
      {(titulo || accion) && (
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            {titulo && <h2 className="text-[16px] font-bold tracking-[-0.2px] text-ink">{titulo}</h2>}
            {subtitulo && <p className="mt-0.5 text-[12px] text-muted">{subtitulo}</p>}
          </div>
          {accion}
        </header>
      )}
      {children}
    </section>
  )
}
