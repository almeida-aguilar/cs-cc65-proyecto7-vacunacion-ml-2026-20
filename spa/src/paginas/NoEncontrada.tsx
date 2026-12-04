import { Link } from 'react-router-dom'
import { Pagina } from '../componentes/Pagina.tsx'
import { Tarjeta } from '../componentes/Tarjeta.tsx'

export function NoEncontrada() {
  return (
    <Pagina titulo="Página no encontrada" subtitulo="La ruta solicitada no existe en VacunaRisk">
      <Tarjeta>
        <Link to="/" className="text-[14px] font-semibold text-primary hover:underline">
          Ir al panel de impacto
        </Link>
      </Tarjeta>
    </Pagina>
  )
}
