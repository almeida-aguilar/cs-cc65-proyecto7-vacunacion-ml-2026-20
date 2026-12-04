// Utilidades de conexión del WebSocket: URL y espera entre reintentos.

const ESPERA_INICIAL_MS = 1000
const ESPERA_MAXIMA_MS = 30_000
/** Tras estos fallos seguidos se comprueba la sesión (un 401 la cierra). */
export const FALLOS_ANTES_DE_VERIFICAR = 3

export function urlWebSocket(token: string): string {
  const protocolo = window.location.protocol === 'https:' ? 'wss' : 'ws'
  return `${protocolo}://${window.location.host}/ws?token=${encodeURIComponent(token)}`
}

/** Espera exponencial con tope y un 20 % de variación aleatoria. */
export function esperaReconexion(intento: number): number {
  const base = Math.min(ESPERA_INICIAL_MS * 2 ** intento, ESPERA_MAXIMA_MS)
  return Math.round(base * (0.8 + Math.random() * 0.4))
}
