import { AlertTriangle, Inbox, RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { textoError } from '../utilidades/errores.ts'
import { Boton } from './Boton.tsx'
import { unirClases } from './clases.ts'

interface PropiedadesEsqueleto {
  /** Número de filas grises. */
  filas?: number
  /** Alto de cada fila (clase de Tailwind). */
  alto?: string
  className?: string
}

/** Marcador de carga con filas grises animadas. */
export function Esqueleto({ filas = 4, alto = 'h-5', className }: PropiedadesEsqueleto) {
  return (
    <div className={unirClases('space-y-3', className)} role="status" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: filas }, (_, indice) => (
        <div
          key={indice}
          className={unirClases('animate-pulse rounded-md bg-bg', alto)}
          style={{ width: `${100 - ((indice * 17) % 35)}%` }}
          aria-hidden="true"
        />
      ))}
    </div>
  )
}

interface PropiedadesMensajeError {
  causa: unknown
  alReintentar?: () => void
  className?: string
}

/** Error de un bloque con botón «Reintentar». */
export function MensajeError({ causa, alReintentar, className }: PropiedadesMensajeError) {
  return (
    <div
      role="alert"
      className={unirClases(
        'flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-risk-soft px-4 py-3 text-[13px] text-risk',
        className,
      )}
    >
      <p className="flex items-start gap-2 font-medium">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>No se pudieron cargar los datos. {textoError(causa)}</span>
      </p>
      {alReintentar && (
        <Boton variante="secundario" className="h-8 px-3 text-[13px]" icono={<RotateCw className="size-3.5" aria-hidden="true" />} onClick={alReintentar}>
          Reintentar
        </Boton>
      )}
    </div>
  )
}

/** Estado vacío de un bloque. */
export function MensajeVacio({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={unirClases('flex items-center gap-2 rounded-[10px] bg-bg px-4 py-6 text-[13px] text-muted', className)}>
      <Inbox className="size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  )
}

/** Lo mínimo de un resultado de useQuery que necesita BloqueConsulta. */
interface ConsultaBasica<T> {
  data: T | undefined
  isPending: boolean
  isError: boolean
  error: unknown
  refetch: () => unknown
}

interface PropiedadesBloqueConsulta<T> {
  consulta: ConsultaBasica<T>
  /** Contenido mientras carga (por defecto, cuatro filas grises). */
  esqueleto?: ReactNode
  /** Devuelve true si los datos no tienen nada que mostrar. */
  esVacio?: (datos: T) => boolean
  mensajeVacio?: ReactNode
  children: (datos: T) => ReactNode
}

/**
 * Muestra el esqueleto, el error con «Reintentar», el estado vacío o el
 * contenido de una consulta. Si hay datos previos y la recarga falla, se
 * siguen mostrando los datos.
 */
export function BloqueConsulta<T>({
  consulta,
  esqueleto,
  esVacio,
  mensajeVacio = 'No hay datos para mostrar.',
  children,
}: PropiedadesBloqueConsulta<T>) {
  const { data, isPending, isError, error, refetch } = consulta
  if (data === undefined) {
    if (isError) return <MensajeError causa={error} alReintentar={() => void refetch()} />
    if (isPending) return <>{esqueleto ?? <Esqueleto />}</>
    return <MensajeVacio>{mensajeVacio}</MensajeVacio>
  }
  if (esVacio?.(data)) return <MensajeVacio>{mensajeVacio}</MensajeVacio>
  return <>{children(data)}</>
}
