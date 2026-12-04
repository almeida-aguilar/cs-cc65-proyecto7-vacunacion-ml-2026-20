import { formatearProbabilidad } from '../utilidades/formato.ts'

interface PropiedadesMedidor {
  /** Probabilidad entre 0 y 1. */
  valor: number
  /** Umbral entre 0 y 1; se dibuja como una marca negra. */
  umbral: number
  /** Clase de color del arco lleno (stroke-*). */
  colorArco: string
}

const RADIO = 80
const CENTRO_X = 100
const CENTRO_Y = 96
const GROSOR = 16

/** Punto del semicírculo para una proporción (0 = izquierda, 1 = derecha). */
function punto(proporcion: number, radio = RADIO) {
  const angulo = Math.PI * (1 - proporcion)
  return { x: CENTRO_X + radio * Math.cos(angulo), y: CENTRO_Y - radio * Math.sin(angulo) }
}

function arco(desde: number, hasta: number): string {
  const inicio = punto(desde)
  const fin = punto(hasta)
  return `M ${inicio.x} ${inicio.y} A ${RADIO} ${RADIO} 0 0 1 ${fin.x} ${fin.y}`
}

/** Medidor semicircular SVG con la probabilidad y la marca del umbral. */
export function Medidor({ valor, umbral, colorArco }: PropiedadesMedidor) {
  const proporcion = Math.min(Math.max(valor, 0), 1)
  const marcaInterior = punto(umbral, RADIO - GROSOR / 2 - 6)
  const marcaExterior = punto(umbral, RADIO + GROSOR / 2 + 6)
  return (
    <figure className="flex flex-col items-center">
      <svg
        viewBox="0 0 200 112"
        className="w-full max-w-[220px]"
        role="img"
        aria-label={`Probabilidad ${Math.round(proporcion * 100)} %, umbral ${formatearProbabilidad(umbral)}`}
      >
        <path d={arco(0, 1)} fill="none" strokeWidth={GROSOR} strokeLinecap="round" className="stroke-bg" />
        {proporcion > 0.005 && (
          <path d={arco(0, proporcion)} fill="none" strokeWidth={GROSOR} strokeLinecap="round" className={colorArco} />
        )}
        <line
          x1={marcaInterior.x}
          y1={marcaInterior.y}
          x2={marcaExterior.x}
          y2={marcaExterior.y}
          strokeWidth={3}
          strokeLinecap="round"
          className="stroke-ink"
        />
        <text
          x={CENTRO_X}
          y={CENTRO_Y - 4}
          textAnchor="middle"
          className="fill-ink text-[34px] font-extrabold tracking-[-0.8px]"
        >
          {Math.round(proporcion * 100)} %
        </text>
      </svg>
      <figcaption className="mt-1 text-[12px] text-muted">
        Umbral {formatearProbabilidad(umbral)} (marca negra)
      </figcaption>
    </figure>
  )
}
