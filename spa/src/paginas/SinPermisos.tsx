import { Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Pagina } from '../componentes/Pagina.tsx'
import { Tarjeta } from '../componentes/Tarjeta.tsx'

/** Se muestra cuando el rol del usuario no puede abrir la ruta pedida. */
export function SinPermisos() {
  return (
    <Pagina titulo="Sin permisos" subtitulo="Esta sección solo está disponible para el rol administrador">
      <Tarjeta className="mx-auto mt-10 max-w-[480px] text-center">
        <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-risk-soft text-risk">
          <Lock className="size-5" aria-hidden="true" />
        </span>
        <h2 className="text-[18px] font-bold text-ink">No tienes permisos para ver esta sección</h2>
        <p className="mt-2 text-[13px] text-muted">
          Tu usuario tiene rol <strong>analista</strong>. El entrenamiento y el clúster requieren rol administrador.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex h-10 items-center rounded-[10px] bg-primary px-4 text-[14px] font-semibold text-white hover:bg-[#095d54]"
        >
          Volver al panel de impacto
        </Link>
      </Tarjeta>
    </Pagina>
  )
}
