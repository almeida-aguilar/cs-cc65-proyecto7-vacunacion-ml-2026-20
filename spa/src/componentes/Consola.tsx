import { ArrowDown } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { unirClases } from './clases.ts'

export interface LineaConsola {
  id: number
  contenido: ReactNode
}

interface PropiedadesConsola {
  lineas: LineaConsola[]
  /** Nombre accesible del registro. */
  etiqueta: string
  tema?: 'claro' | 'oscuro'
  /** Alto máximo (clase de Tailwind). */
  alto?: string
  vacio?: ReactNode
}

const TOLERANCIA_FINAL_PX = 24

/**
 * Consola de texto monoespaciado que baja sola con cada línea nueva. Si la
 * persona sube para leer, el desplazamiento automático se pausa hasta que
 * vuelva al final (o pulse «Ir a lo último»).
 */
export function Consola({ lineas, etiqueta, tema = 'claro', alto = 'h-72', vacio }: PropiedadesConsola) {
  const contenedor = useRef<HTMLDivElement>(null)
  const pegadoAlFinal = useRef(true)
  const [pausado, setPausado] = useState(false)

  useLayoutEffect(() => {
    const elemento = contenedor.current
    if (elemento && pegadoAlFinal.current) elemento.scrollTop = elemento.scrollHeight
  }, [lineas])

  const alDesplazar = () => {
    const elemento = contenedor.current
    if (!elemento) return
    const alFinal = elemento.scrollHeight - elemento.scrollTop - elemento.clientHeight < TOLERANCIA_FINAL_PX
    pegadoAlFinal.current = alFinal
    setPausado(!alFinal)
  }

  const irAlFinal = () => {
    const elemento = contenedor.current
    if (!elemento) return
    pegadoAlFinal.current = true
    setPausado(false)
    elemento.scrollTop = elemento.scrollHeight
  }

  const oscuro = tema === 'oscuro'
  return (
    <div className="relative">
      <div
        ref={contenedor}
        onScroll={alDesplazar}
        role="log"
        aria-label={etiqueta}
        tabIndex={0}
        className={unirClases(
          'overflow-y-auto rounded-xl px-4 py-3 font-mono text-[12px] leading-[22px]',
          oscuro ? 'bg-sidebar text-sidebar-ink' : 'bg-bg text-ink',
          alto,
        )}
      >
        {lineas.length === 0 ? (
          <p className={oscuro ? 'text-sidebar-muted' : 'text-muted'}>{vacio ?? 'Sin líneas todavía.'}</p>
        ) : (
          <ol>
            {lineas.map((linea) => (
              <li key={linea.id} className="break-words">
                {linea.contenido}
              </li>
            ))}
          </ol>
        )}
      </div>
      {pausado && (
        <button
          type="button"
          onClick={irAlFinal}
          className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[12px] font-semibold text-white shadow"
        >
          <ArrowDown className="size-3.5" aria-hidden="true" />
          Desplazamiento pausado · ir a lo último
        </button>
      )}
    </div>
  )
}
