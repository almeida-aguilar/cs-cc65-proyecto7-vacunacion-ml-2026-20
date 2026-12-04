// Reloj para textos relativos («hace 3 s») que deben refrescarse solos.

import { useEffect, useState } from 'react'

/** Devuelve Date.now() y lo actualiza cada `intervaloMs`. */
export function useAhora(intervaloMs = 1000): number {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), intervaloMs)
    return () => clearInterval(reloj)
  }, [intervaloMs])
  return ahora
}
