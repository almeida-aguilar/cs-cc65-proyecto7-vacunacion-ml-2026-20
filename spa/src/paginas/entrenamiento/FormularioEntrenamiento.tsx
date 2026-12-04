import { AlertTriangle, Play, RotateCcw } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { DetalleNodo, PeticionEntrenamiento } from '../../api/tipos.ts'
import { Boton } from '../../componentes/Boton.tsx'
import { Campo } from '../../componentes/Campo.tsx'
import { Esqueleto, MensajeError } from '../../componentes/EstadoConsulta.tsx'
import { Insignia } from '../../componentes/Insignia.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { TEXTO_CORTO_ESTADO_NODO, VARIANTE_ESTADO_NODO } from '../admin/textosAdmin.ts'
import {
  REGLAS,
  validarEntrenamiento,
  VALORES_POR_DEFECTO,
  type CampoEntrenamiento,
  type ValoresFormulario,
} from './validacionEntrenamiento.ts'

interface PropiedadesFormulario {
  alEnviar: (peticion: Required<PeticionEntrenamiento>) => void
  enviando: boolean
  /** Mensaje del último intento fallido (409, 400, 503…). */
  aviso: string | null
  enCurso: boolean
  nodos: {
    datos: DetalleNodo[] | undefined
    cargando: boolean
    error: unknown
    reintentar: () => void
  }
}

const CAMPOS: { campo: CampoEntrenamiento; ayuda: string; modoTeclado: 'numeric' | 'decimal' }[] = [
  { campo: 'epocas', ayuda: 'Pasadas completas por los datos', modoTeclado: 'numeric' },
  { campo: 'lote', ayuda: 'Filas por paso de gradiente', modoTeclado: 'numeric' },
  { campo: 'tasa', ayuda: 'Tamaño del paso del descenso', modoTeclado: 'decimal' },
  { campo: 'peso_positivo', ayuda: 'Peso de quien deserta (clase 1)', modoTeclado: 'decimal' },
  { campo: 'semilla', ayuda: 'Fija el orden de los lotes', modoTeclado: 'numeric' },
]

function etiquetaNodo(nodo: DetalleNodo): string {
  const puerto = /:(\d+)$/.exec(nodo.direccion)?.[1]
  return puerto ? `${nodo.id} · :${puerto}` : nodo.id
}

/** Hiperparámetros de POST /train, nodos participantes y botón de inicio. */
export function FormularioEntrenamiento({ alEnviar, enviando, aviso, enCurso, nodos }: PropiedadesFormulario) {
  const [valores, setValores] = useState<ValoresFormulario>(VALORES_POR_DEFECTO)
  const [intentado, setIntentado] = useState(false)
  const { errores } = validarEntrenamiento(valores)
  const erroresVisibles = intentado ? errores : {}

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    setIntentado(true)
    const { peticion } = validarEntrenamiento(valores)
    if (!peticion) {
      const primero = CAMPOS.find(({ campo }) => errores[campo])
      if (primero) document.getElementById(`entrenamiento-${primero.campo}`)?.focus()
      return
    }
    alEnviar(peticion)
  }

  const sanos = nodos.datos?.filter((nodo) => nodo.estado === 'healthy').length ?? 0

  return (
    <Tarjeta
      titulo="Hiperparámetros"
      subtitulo="Se envían a POST /train; la API responde 202 y el progreso llega por WebSocket"
      className="h-fit"
    >
      <form onSubmit={enviar} noValidate>
        <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
          {CAMPOS.map(({ campo, ayuda, modoTeclado }) => (
            <Campo
              key={campo}
              id={`entrenamiento-${campo}`}
              etiqueta={REGLAS[campo].etiqueta}
              inputMode={modoTeclado}
              autoComplete="off"
              value={valores[campo]}
              onChange={(evento) => setValores((anteriores) => ({ ...anteriores, [campo]: evento.target.value }))}
              error={Boolean(erroresVisibles[campo])}
              ayuda={erroresVisibles[campo] ?? ayuda}
            />
          ))}
          <div className="flex items-end pb-6">
            <Boton
              variante="fantasma"
              className="h-9 px-2 text-[13px]"
              icono={<RotateCcw className="size-3.5" aria-hidden="true" />}
              onClick={() => {
                setValores(VALORES_POR_DEFECTO)
                setIntentado(false)
              }}
            >
              Valores por defecto
            </Boton>
          </div>
        </div>

        <fieldset className="mt-2">
          <legend className="mb-2 text-[13px] font-medium text-muted">Nodos participantes</legend>
          {nodos.datos === undefined ? (
            nodos.error ? (
              <MensajeError causa={nodos.error} alReintentar={nodos.reintentar} />
            ) : (
              <Esqueleto filas={1} alto="h-6" />
            )
          ) : nodos.datos.length === 0 ? (
            <p className="text-[13px] text-risk">La API no tiene nodos ML configurados: POST /train responderá 503.</p>
          ) : (
            <>
              <ul className="flex flex-wrap gap-2">
                {nodos.datos.map((nodo) => (
                  <li key={nodo.id}>
                    <Insignia variante={VARIANTE_ESTADO_NODO[nodo.estado]}>
                      {etiquetaNodo(nodo)}
                      {nodo.estado !== 'healthy' && ` (${TEXTO_CORTO_ESTADO_NODO[nodo.estado]})`}
                    </Insignia>
                  </li>
                ))}
              </ul>
              {sanos < nodos.datos.length && (
                <p className="mt-2 text-[12px] text-warn">
                  {sanos === 0
                    ? 'Ningún nodo responde: el entrenamiento fallará al conectar.'
                    : `Solo ${sanos} de ${nodos.datos.length} nodos responden: se entrenará con los que estén activos.`}
                </p>
              )}
            </>
          )}
        </fieldset>

        <Boton type="submit" anchoCompleto className="mt-5 h-11" disabled={enviando} icono={<Play className="size-4" aria-hidden="true" />}>
          {enviando ? 'Enviando…' : 'Iniciar entrenamiento distribuido'}
        </Boton>

        <div aria-live="polite">
          {aviso && (
            <p role="alert" className="mt-3 flex items-start gap-2 rounded-[10px] bg-warn-soft px-3 py-2.5 text-[13px] text-ink">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
              {aviso}
            </p>
          )}
        </div>
        <p className="mt-3 text-[12px] text-subtle">
          {enCurso
            ? 'Hay un entrenamiento en curso: si lanzas otro, la API responderá 409 y el actual seguirá su curso.'
            : 'Solo puede correr un entrenamiento a la vez: si ya hay uno en curso, la API responde 409.'}
        </p>
      </form>
    </Tarjeta>
  )
}
