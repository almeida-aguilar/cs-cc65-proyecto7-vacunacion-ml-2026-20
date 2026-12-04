import { LogOut } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAutenticacion } from '../autenticacion/useAutenticacion.ts'
import { NAVEGACION, TITULOS_SECCION, type SeccionMenu } from '../navegacion.ts'
import { Avatar } from './Avatar.tsx'
import { unirClases } from './clases.ts'
import { Logo } from './Logo.tsx'

const SECCIONES: SeccionMenu[] = ['modulos', 'administracion']

/** Menú lateral oscuro de 248 px con los módulos visibles para el rol actual. */
export function Sidebar() {
  const { usuario, cerrarSesion } = useAutenticacion()
  const rol = usuario?.rol ?? 'analista'

  return (
    <aside className="flex h-full w-[248px] shrink-0 flex-col bg-sidebar px-4 pt-6 pb-5 text-sidebar-ink">
      <Logo className="px-2" />

      <nav aria-label="Navegación principal" className="mt-8 flex-1">
        {SECCIONES.map((seccion) => {
          const entradas = NAVEGACION.filter((entrada) => entrada.seccion === seccion && entrada.roles.includes(rol))
          if (entradas.length === 0) return null
          return (
            <div key={seccion} className="mb-5">
              <p className="mb-2.5 px-3 text-[11px] font-bold tracking-[0.9px] text-sidebar-muted uppercase">
                {TITULOS_SECCION[seccion]}
              </p>
              <ul className="space-y-1.5">
                {entradas.map(({ ruta, etiqueta, icono: Icono }) => (
                  <li key={ruta}>
                    <NavLink
                      to={ruta}
                      end={ruta === '/'}
                      className={({ isActive }) =>
                        unirClases(
                          'flex h-10 items-center gap-3 rounded-[10px] px-3 text-[14.5px] font-medium transition-colors focus-visible:outline-sidebar-ink',
                          isActive
                            ? 'bg-primary font-semibold text-white'
                            : 'text-sidebar-ink hover:bg-sidebar-line hover:text-white',
                        )
                      }
                    >
                      <Icono className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      {etiqueta}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </nav>

      {usuario && (
        <div className="flex items-center gap-3 rounded-xl bg-sidebar-line px-3 py-3">
          <Avatar iniciales={usuario.iniciales} tono="oscuro" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-semibold text-white">{usuario.nombre}</p>
            <p className="truncate text-[11px] text-sidebar-muted">
              {usuario.rol === 'admin' ? 'Administrador' : 'Analista'} · JWT
            </p>
          </div>
          <button
            type="button"
            onClick={cerrarSesion}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="rounded-md p-1 text-sidebar-ink transition-colors hover:bg-sidebar hover:text-white focus-visible:outline-sidebar-ink"
          >
            <LogOut className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}
    </aside>
  )
}
