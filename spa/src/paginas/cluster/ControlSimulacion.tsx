import { FlaskConical } from 'lucide-react'
import { useState } from 'react'
import type { DetalleNodo } from '../../api/tipos.ts'
import { Boton } from '../../componentes/Boton.tsx'

/**
 * Solo en modo simulado (VITE_USAR_SIMULACION=1): botones para tumbar y
 * restablecer un nodo y comprobar cómo lo muestra la pantalla. El módulo de
 * simulación se importa bajo demanda, así no entra en el build normal.
 */
export function ControlSimulacion({ nodos }: { nodos: DetalleNodo[] }) {
  const [ocupado, setOcupado] = useState(false)

  const alternar = async (id: string) => {
    setOcupado(true)
    const { alternarCaidaNodoSimulado } = await import('../../simulacion/clusterSimulado.ts')
    alternarCaidaNodoSimulado(id)
    setOcupado(false)
  }

  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-warn bg-warn-soft px-4 py-3 text-[13px] text-ink">
      <FlaskConical className="size-4 shrink-0 text-warn" aria-hidden="true" />
      <span className="font-semibold">Modo simulado:</span>
      {nodos.map((nodo) => (
        <Boton key={nodo.id} variante="secundario" className="h-8 px-3 text-[12.5px]" disabled={ocupado} onClick={() => void alternar(nodo.id)}>
          {nodo.estado === 'caido' ? `Restablecer ${nodo.id}` : `Simular caída de ${nodo.id}`}
        </Boton>
      ))}
      <span className="text-[12px] text-muted">También: abre la SPA con «?nodo_caido=nodo-2» en la URL.</span>
    </div>
  )
}
