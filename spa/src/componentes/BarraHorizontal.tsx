import { unirClases } from './clases.ts'

interface PropiedadesBarraHorizontal {
  /** Valor de la barra (mismas unidades que `maximo`). */
  valor: number
  maximo: number
  /** Clase de color del relleno (p. ej. `bg-risk`). */
  color?: string
  /** Posición de una marca vertical (promedio, umbral), en las unidades de `valor`. */
  marca?: number
  /** Texto de la marca para lectores de pantalla y tooltip. */
  textoMarca?: string
  /** Alto de la pista (clase de Tailwind). */
  alto?: string
  className?: string
}

const porcentaje = (valor: number, maximo: number) =>
  maximo > 0 ? Math.min(Math.max((valor / maximo) * 100, 0), 100) : 0

/**
 * Barra horizontal con CSS (sin librería de gráficos). Es decorativa: el valor
 * siempre se muestra en texto al lado.
 */
export function BarraHorizontal({
  valor,
  maximo,
  color = 'bg-primary',
  marca,
  textoMarca,
  alto = 'h-2',
  className,
}: PropiedadesBarraHorizontal) {
  return (
    <div className={unirClases('relative w-full rounded-full bg-bg', alto, className)} aria-hidden="true">
      <div className={unirClases('h-full rounded-full', color)} style={{ width: `${porcentaje(valor, maximo)}%` }} />
      {marca !== undefined && (
        <span
          className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-ink"
          style={{ left: `calc(${porcentaje(marca, maximo)}% - 1px)` }}
          title={textoMarca}
        />
      )}
    </div>
  )
}
