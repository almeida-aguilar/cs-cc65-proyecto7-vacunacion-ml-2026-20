// Guarda el JWT en sessionStorage (por defecto) o en localStorage si el
// usuario marcó «Recordarme».

const CLAVE_TOKEN = 'vacunarisk.token'

export function obtenerToken(): string | null {
  return sessionStorage.getItem(CLAVE_TOKEN) ?? localStorage.getItem(CLAVE_TOKEN)
}

export function guardarToken(token: string, recordar: boolean): void {
  borrarToken()
  const almacen = recordar ? localStorage : sessionStorage
  almacen.setItem(CLAVE_TOKEN, token)
}

export function borrarToken(): void {
  sessionStorage.removeItem(CLAVE_TOKEN)
  localStorage.removeItem(CLAVE_TOKEN)
}
