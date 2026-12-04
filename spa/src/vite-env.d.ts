/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "1" activa el modo simulado (sin backend). */
  readonly VITE_USAR_SIMULACION?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
