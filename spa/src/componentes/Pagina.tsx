import type { ReactNode } from 'react'
import { Topbar } from './Topbar.tsx'

interface PropiedadesPagina {
  titulo: string
  subtitulo: string
  children: ReactNode
}

/** Pantalla interna: Topbar fijo y contenido desplazable. */
export function Pagina({ titulo, subtitulo, children }: PropiedadesPagina) {
  return (
    <>
      <Topbar titulo={titulo} subtitulo={subtitulo} />
      <main className="relative flex-1 overflow-y-auto px-8 py-7">{children}</main>
    </>
  )
}
