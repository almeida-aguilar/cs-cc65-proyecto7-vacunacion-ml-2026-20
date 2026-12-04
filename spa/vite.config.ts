import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Mismo enrutamiento que nginx en producción (contrato §1):
// /api/* → API sin el prefijo y /ws → WebSocket de la API.
const destinoApi = process.env.VITE_API_DESTINO ?? 'http://localhost:8080'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: destinoApi,
        changeOrigin: true,
        rewrite: (ruta) => ruta.replace(/^\/api/, ''),
      },
      '/ws': {
        target: destinoApi,
        ws: true,
        changeOrigin: true,
      },
    },
  },
})
