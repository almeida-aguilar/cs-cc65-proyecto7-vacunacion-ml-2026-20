import { useWs } from '../ws/useWs.ts'
import { unirClases } from './clases.ts'

/** Pastilla del Topbar con el estado del WebSocket compartido. */
export function EstadoConexion() {
  const { estado } = useWs()
  const enVivo = estado === 'en_vivo'
  return (
    <span
      role="status"
      aria-live="polite"
      className={unirClases(
        'inline-flex h-7 items-center gap-2 rounded-full px-3 text-[12px] font-semibold',
        enVivo ? 'bg-ok-soft text-ok' : 'bg-bg text-muted',
      )}
    >
      <span
        className={unirClases('size-2 rounded-full', enVivo ? 'bg-ok' : 'animate-pulse bg-subtle')}
        aria-hidden="true"
      />
      {enVivo ? 'En vivo · /ws' : 'Reconectando…'}
    </span>
  )
}
