import { Pagina } from '../componentes/Pagina.tsx'
import { Tarjeta } from '../componentes/Tarjeta.tsx'

interface PropiedadesPaginaPendiente {
  titulo: string
  subtitulo: string
  issue: string
  /** Endpoints o eventos que usará la pantalla (contrato §7). */
  datos: string
}

/** Pantalla interna cuyo contenido se construye en otro issue. */
export function PaginaPendiente({ titulo, subtitulo, issue, datos }: PropiedadesPaginaPendiente) {
  return (
    <Pagina titulo={titulo} subtitulo={subtitulo}>
      <Tarjeta titulo={`Esta sección se construye en el issue ${issue}`} subtitulo={`Datos: ${datos}`}>
        <p className="text-[13px] text-muted">
          La navegación, la sesión y la conexión en vivo ya están listas; aquí irá el contenido de la pantalla de Figma.
        </p>
      </Tarjeta>
    </Pagina>
  )
}
