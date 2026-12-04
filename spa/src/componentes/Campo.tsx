import { ChevronDown } from 'lucide-react'
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { unirClases } from './clases.ts'

const CLASES_CONTROL =
  'h-11 w-full rounded-[10px] border border-border bg-surface px-3.5 text-[15px] text-ink placeholder:text-subtle transition-colors focus:border-primary focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/30 disabled:bg-bg disabled:text-subtle'

interface PropiedadesBase {
  etiqueta: string
  /** Mensaje de ayuda o error bajo el control. */
  ayuda?: ReactNode
  error?: boolean
  className?: string
}

type PropiedadesEntrada = PropiedadesBase & InputHTMLAttributes<HTMLInputElement> & { tipo?: 'entrada' }

type PropiedadesSelector = PropiedadesBase &
  SelectHTMLAttributes<HTMLSelectElement> & {
    tipo: 'selector'
    opciones: { valor: string; etiqueta: string }[]
  }

/** Etiqueta + input o select con el estilo de Figma. */
export function Campo(propiedades: PropiedadesEntrada | PropiedadesSelector) {
  const idGenerado = useId()
  const id = propiedades.id ?? idGenerado
  const idAyuda = `${id}-ayuda`
  const { etiqueta, ayuda, error = false, className } = propiedades

  let control: ReactNode
  if (propiedades.tipo === 'selector') {
    const { etiqueta: _e, ayuda: _a, error: _r, className: _c, tipo: _t, opciones, ...resto } = propiedades
    control = (
      <div className="relative">
        <select
          {...resto}
          id={id}
          aria-invalid={error || undefined}
          aria-describedby={ayuda ? idAyuda : undefined}
          className={unirClases(CLASES_CONTROL, 'appearance-none pr-10', error && 'border-risk')}
        >
          {opciones.map((opcion) => (
            <option key={opcion.valor} value={opcion.valor}>
              {opcion.etiqueta}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
      </div>
    )
  } else {
    const { etiqueta: _e, ayuda: _a, error: _r, className: _c, tipo: _t, ...resto } = propiedades
    control = (
      <input
        {...resto}
        id={id}
        aria-invalid={error || undefined}
        aria-describedby={ayuda ? idAyuda : undefined}
        className={unirClases(CLASES_CONTROL, error && 'border-risk')}
      />
    )
  }

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-muted">
        {etiqueta}
      </label>
      {control}
      {ayuda && (
        <p id={idAyuda} className={unirClases('mt-1.5 text-[12px]', error ? 'text-risk' : 'text-subtle')}>
          {ayuda}
        </p>
      )}
    </div>
  )
}
