import { useUmbral } from '../api/consultas.ts'
import { useAutenticacion } from '../autenticacion/useAutenticacion.ts'
import { Avatar } from './Avatar.tsx'
import { EstadoConexion } from './EstadoConexion.tsx'

interface PropiedadesTopbar {
  titulo: string
  subtitulo: string
}

const formatoUmbral = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Barra superior de 80 px: título, subtítulo, estado del WebSocket, umbral y avatar. */
export function Topbar({ titulo, subtitulo }: PropiedadesTopbar) {
  const { usuario } = useAutenticacion()
  const umbral = useUmbral()

  return (
    <header className="flex h-20 shrink-0 items-center justify-between gap-6 border-b border-border bg-surface px-10 py-[22px]">
      <div className="min-w-0">
        <h1 className="truncate text-[22px] leading-7 font-extrabold tracking-[-0.33px] text-ink">{titulo}</h1>
        <p className="truncate text-[13px] text-muted">{subtitulo}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <EstadoConexion />
        <span className="inline-flex h-7 items-center gap-2 rounded-full bg-bg px-3 text-[12px] font-medium text-muted">
          Umbral
          <span className="font-mono font-semibold text-ink">{umbral === null ? '—' : formatoUmbral.format(umbral)}</span>
        </span>
        {usuario && (
          <span title={`${usuario.nombre} (${usuario.correo})`}>
            <Avatar iniciales={usuario.iniciales} />
            <span className="sr-only">Sesión de {usuario.nombre}</span>
          </span>
        )}
      </div>
    </header>
  )
}
