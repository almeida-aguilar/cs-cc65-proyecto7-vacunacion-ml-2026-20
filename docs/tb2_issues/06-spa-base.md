⚛️ [SPA] Base del frontend: React + TypeScript + Vite, login y despliegue
etiquetas: enhancement

## Objetivo (TB2)
Crear la estructura de la SPA en `spa/` sobre la que se construyen las pantallas.

## Criterios de aceptación
- [ ] Proyecto Vite (React 18 + TypeScript) con React Router, TanStack Query, Tailwind + shadcn/ui y Recharts.
- [ ] Cliente HTTP con el JWT, tipos de las respuestas de la API y hook `useWs` con reconexión.
- [ ] Pantalla de login, rutas protegidas por rol, layout con menú lateral (usuario y admin) y cierre de sesión.
- [ ] Estilos tomados del diseño de Figma (colores, tipografía, espaciado).
- [ ] `spa/Dockerfile` multi-etapa (node → nginx) y `nginx.conf` que sirve la SPA y redirige `/api` y `/ws` a la API.
- [ ] Servicio `spa` activo en `docker-compose.yml` (puerto 3000).
- [ ] `npm run build` y `npm run lint` sin errores; job de la SPA en GitHub Actions.

## Dependencias
{{03}}.
