// Canal interno del modo simulado: el servidor simulado publica aquí los
// eventos que la API real enviaría por /ws (p. ej. `prediccion`) y el socket
// simulado los reenvía a la SPA.

import type { EventoWs, TipoEventoWs } from '../api/tipos.ts'

type Oyente = (evento: EventoWs) => void

const oyentes = new Set<Oyente>()

export function publicarSimulado<T extends TipoEventoWs>(tipo: T, datos: EventoWs<T>['datos']): void {
  const evento = { tipo, fecha: new Date().toISOString(), datos } as EventoWs
  oyentes.forEach((oyente) => oyente(evento))
}

/** Se suscribe a los eventos simulados; devuelve la función para anular la suscripción. */
export function escucharSimulado(oyente: Oyente): () => void {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}
