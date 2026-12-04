import { Lock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ErrorApi } from '../api/cliente.ts'
import type { Rol } from '../api/tipos.ts'
import { useAutenticacion } from '../autenticacion/useAutenticacion.ts'
import { Boton } from '../componentes/Boton.tsx'
import { Campo } from '../componentes/Campo.tsx'
import { unirClases } from '../componentes/clases.ts'
import { Logo } from '../componentes/Logo.tsx'

const TOTAL_PUNTOS = 15
/** Posición del punto distinto: una de cada quince personas. */
const PUNTO_DESERTOR = 9

const CIFRAS = [
  { valor: '30,6 M', texto: 'personas analizadas' },
  { valor: '1,40×', texto: 'más riesgo en zona rural' },
  { valor: '< 2 ms', texto: 'por predicción en la API' },
]

const OPCIONES_ROL: { valor: Rol; etiqueta: string }[] = [
  { valor: 'analista', etiqueta: 'Analista' },
  { valor: 'admin', etiqueta: 'Administrador' },
]

function mensajeError(causa: unknown): string {
  if (causa instanceof ErrorApi) {
    if (causa.estado === 401) return 'Correo o contraseña incorrectos.'
    if (causa.estado === 403) return 'Tu usuario no tiene rol administrador. Ingresa como analista.'
    if (causa.estado === 429) {
      const espera = causa.reintentarEn ? ` Vuelve a intentarlo en ${causa.reintentarEn} s.` : ''
      return `Demasiados intentos de inicio de sesión.${espera}`
    }
    return causa.message
  }
  return 'No se pudo iniciar sesión. Inténtalo de nuevo.'
}

function PanelHistoria() {
  return (
    <section className="hidden w-[640px] shrink-0 flex-col justify-between bg-sidebar px-16 pt-14 pb-12 text-white lg:flex">
      <Logo />

      <div>
        <p className="text-[11px] font-semibold tracking-[1px] text-sidebar-muted uppercase">
          CC65 · Programación concurrente y distribuida
        </p>
        <h1 className="mt-7 max-w-[520px] text-[42px] leading-[50px] font-extrabold tracking-[-1px]">
          Una de cada quince personas no volvió por su segunda dosis.
        </h1>

        <ol className="mt-7 flex gap-3" aria-label="Quince personas: catorce volvieron y una no">
          {Array.from({ length: TOTAL_PUNTOS }, (_, indice) => (
            <li
              key={indice}
              className={unirClases(
                'size-5 rounded-full',
                indice === PUNTO_DESERTOR ? 'border-2 border-dashed border-[#e2765c]' : 'bg-acento',
              )}
            />
          ))}
        </ol>

        <p className="mt-7 max-w-[512px] text-[16px] leading-[26px] text-sidebar-ink">
          VacunaRisk estima quién está en riesgo de abandonar su esquema y en qué provincias conviene enviar brigadas
          móviles, con una regresión logística entrenada en un clúster de nodos Go.
        </p>

        <ul className="mt-9 flex gap-4">
          {CIFRAS.map((cifra) => (
            <li key={cifra.valor} className="w-[160px] rounded-xl bg-white/[0.08] px-4 py-3.5">
              <p className="text-[24px] leading-8 font-extrabold tracking-[-0.4px]">{cifra.valor}</p>
              <p className="mt-0.5 text-[12px] leading-4 text-sidebar-muted">{cifra.texto}</p>
            </li>
          ))}
        </ul>
      </div>

      <p className="max-w-[512px] text-[12px] leading-[18px] text-sidebar-muted">
        Fuente: Registro Nacional de Vacunación contra la COVID-19 · Plataforma Nacional de Datos Abiertos
      </p>
    </section>
  )
}

/** Pantalla 01 · Inicio de sesión. */
export function Login() {
  const { estado, iniciarSesion, sesionExpirada } = useAutenticacion()
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const destino = (ubicacion.state as { desde?: string } | null)?.desde ?? '/'

  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [rol, setRol] = useState<Rol>('admin')
  const [recordar, setRecordar] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [avisoContrasena, setAvisoContrasena] = useState(false)

  if (estado === 'autenticado') return <Navigate to={destino} replace />

  const enviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    setError(null)
    setEnviando(true)
    try {
      await iniciarSesion({ correo, contrasena, rol, recordar })
      navegar(destino, { replace: true })
    } catch (causa) {
      setError(mensajeError(causa))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="flex min-h-full bg-bg">
      <PanelHistoria />

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-[440px] rounded-[20px] bg-surface px-10 pt-10 pb-9 shadow-[0_12px_40px_-12px_rgba(16,32,29,0.18),0_2px_6px_rgba(16,32,29,0.04)]">
          <div className="mb-8 lg:hidden">
            <Logo conTexto={false} />
          </div>
          <h2 className="text-[26px] leading-8 font-extrabold tracking-[-0.5px] text-ink">Iniciar sesión</h2>
          <p className="mt-1.5 text-[14px] leading-5 text-muted">
            Accede para consultar predicciones, lanzar entrenamientos y revisar el clúster.
          </p>

          {sesionExpirada && !error && (
            <p role="status" className="mt-4 rounded-[10px] bg-warn-soft px-3.5 py-2.5 text-[13px] text-warn">
              Tu sesión expiró. Vuelve a iniciar sesión.
            </p>
          )}

          <form className="mt-5" onSubmit={enviar} noValidate>
            <Campo
              etiqueta="Correo"
              type="email"
              autoComplete="username"
              placeholder="nombre@correo.pe"
              value={correo}
              onChange={(evento) => setCorreo(evento.target.value)}
              required
            />
            <Campo
              className="mt-5"
              etiqueta="Contraseña"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={contrasena}
              onChange={(evento) => setContrasena(evento.target.value)}
              required
            />

            <fieldset className="mt-5">
              <legend className="mb-1.5 text-[13px] font-medium text-muted">Ingresar como</legend>
              <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-bg p-1">
                {OPCIONES_ROL.map((opcion) => (
                  <label
                    key={opcion.valor}
                    className={unirClases(
                      'flex h-9 cursor-pointer items-center justify-center rounded-lg text-[14px] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary',
                      rol === opcion.valor
                        ? 'bg-surface font-medium text-ink shadow-[0_1px_3px_rgba(16,32,29,0.12)]'
                        : 'text-muted hover:text-ink',
                    )}
                  >
                    <input
                      type="radio"
                      name="rol"
                      value={opcion.valor}
                      checked={rol === opcion.valor}
                      onChange={() => setRol(opcion.valor)}
                      className="sr-only"
                    />
                    {opcion.etiqueta}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-5 flex items-center justify-between">
              <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-muted">
                <input
                  type="checkbox"
                  checked={recordar}
                  onChange={(evento) => setRecordar(evento.target.checked)}
                  className="size-4 rounded accent-primary"
                />
                Recordarme
              </label>
              <button
                type="button"
                onClick={() => setAvisoContrasena(true)}
                className="text-[14px] font-semibold text-primary hover:underline"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>

            {avisoContrasena && (
              <p role="status" className="mt-3 rounded-[10px] bg-bg px-3.5 py-2.5 text-[13px] text-muted">
                Las contraseñas las gestiona el administrador del sistema. Pídele que restablezca la tuya.
              </p>
            )}

            {error && (
              <p role="alert" className="mt-4 rounded-[10px] bg-risk-soft px-3.5 py-2.5 text-[13px] font-medium text-risk">
                {error}
              </p>
            )}

            <Boton type="submit" anchoCompleto className="mt-5 h-11 text-[15px]" disabled={enviando}>
              {enviando ? 'Ingresando…' : 'Ingresar'}
            </Boton>
          </form>

          <p className="mt-5 flex items-start gap-3 rounded-[10px] bg-primary-soft px-3.5 py-3 text-[13px] leading-[18px] text-primary">
            <Lock className="mt-1.5 size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
            La API entrega un token JWT; las rutas /train y /metrics exigen rol administrador.
          </p>
        </div>
        <p className="mt-7 text-[12px] text-subtle">Trabajo final CC65 · ciclo 2026-20</p>
      </main>
    </div>
  )
}
