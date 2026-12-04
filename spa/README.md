# SPA VacunaRisk

Frontend del TB2 (CC65, caso 7): seguimiento de la deserción de la 2.ª dosis.
React 18 + TypeScript estricto + Vite, Tailwind CSS v4 (tokens de Figma en
`src/estilos.css`), React Router, TanStack Query y lucide-react. Las fuentes
(Plus Jakarta Sans e IBM Plex Mono) vienen de `@fontsource`, sin CDN.

El contrato con la API está en `tb2_insumos/contrato_api_tb2.md`: la SPA siempre
llama a rutas relativas `/api/...` y `/ws`.

## Desarrollo

Requiere Node 22.

```bash
cd spa
npm ci
```

**Sin backend (modo simulado).** `pedir` responde con los ejemplos del contrato
(`/impacto/*` y `/catalogos` con un extracto real de `internal/impacto/datos/`;
`POST /predict/persona` con una fórmula de prueba que valida como la API) y el
WebSocket emite `metricas` cada 5 s y una `prediccion` de una persona al azar cada 7 s.
Para las pantallas de administración, `POST /train` corre un entrenamiento simulado
(`inicio` → un `progreso` por época → `fin` con la evaluación de referencia; otro
`POST /train` mientras corre devuelve 409), `/ejecuciones` trae un historial con una
ejecución fallida, `/admin/escalamiento` las 6 corridas reales y `/admin/logs` un
registro que crece con el evento `log`. En `/cluster` hay botones para tumbar y
restablecer un nodo (o abre la SPA con `?nodo_caido=nodo-2`):

```bash
npm run dev:simulado          # equivale a VITE_USAR_SIMULACION=1 npm run dev
```

Abre http://localhost:5173 e ingresa con cualquier contraseña no vacía y uno de
los correos de prueba: `camila.ibarra@correo.pe`, `ivan.almeida@correo.pe`,
`franz.toledo@correo.pe` (admin) o `analista@correo.pe` (analista). La sesión
toma el rol elegido en «Ingresar como»; un analista que pide «Administrador»
recibe el 403 del contrato, un correo desconocido el 401 y el undécimo intento
en un minuto el 429.

**Con backend.** Levanta la API en `:8080` (`mise run api` o Docker Compose) y:

```bash
npm run dev                   # proxy: /api → :8080 sin prefijo, /ws → :8080/ws
```

`VITE_API_DESTINO=http://otra-maquina:8080 npm run dev` cambia el destino del proxy.

## Verificación y build

```bash
npm run lint                  # ESLint sin advertencias
npm run build                 # tsc -b + vite build → dist/
npm run preview               # sirve dist/ localmente
```

CI (`.github/workflows/spa.yml`) ejecuta `npm ci`, `npm run lint` y `npm run build`
con Node 22 cuando cambia `spa/`.

## Docker

`Dockerfile` multi-etapa (node:22-alpine → nginx:1.27-alpine). `nginx.conf`
sirve el build con fallback a `index.html`, redirige `/api/` a `http://api:8080/`
(quitando el prefijo) y `/ws` a `http://api:8080/ws` con Upgrade, y agrega gzip,
caché larga para `/assets` y cabeceras de seguridad (CSP incluida).

```bash
# Desde la raíz del repo: API + SPA en http://localhost:3000
docker compose --profile api --profile spa up -d --build

# Imagen de demostración sin backend
docker build --build-arg VITE_USAR_SIMULACION=1 -t vacunas-spa:demo spa
```

## Estructura

| Ruta | Contenido |
|---|---|
| `src/api/` | `pedir` (cliente HTTP con Bearer y errores tipados), tipos del contrato, servicios y hooks de React Query. |
| `src/autenticacion/` | `AutenticacionProvider`, `useAutenticacion` y rutas protegidas por rol. |
| `src/ws/` | WebSocket único compartido (`ProveedorWs`, `useWs`, `useEventoWs`) con reconexión exponencial. |
| `src/componentes/` | Sidebar, Topbar, Layout, Tarjeta, Kpi, Campo, Boton, Insignia, pastilla de estado, BarraHorizontal, Medidor, GraficoLineas (SVG propio con tabla accesible), Consola (autoscroll que se pausa) y estados de consulta (esqueleto, error con «Reintentar», vacío). |
| `src/paginas/` | Login, Panel de impacto (`/`), Simulador (`/simulador`), Prioridades (`/prioridades`), Entrenamiento (`/entrenamiento`) y Clúster (`/cluster`) solo para admin, y «Sin permisos». |
| `src/paginas/entrenamiento/` | Formulario de `POST /train` con validación, ejecución en curso y curva de aprendizaje (HTTP + eventos `progreso`), consola de eventos, evaluación del modelo e historial con comparación de curvas. |
| `src/paginas/cluster/` | Topología, origen de las predicciones, tabla de nodos con último latido, escalamiento, latencia de /predict y registros en vivo. |
| `src/utilidades/` | Formato de números es-PE (`30.654.524`, `8,69 %`), textos legibles, errores y exportación CSV (BOM UTF-8, separador `,`). |
| `src/simulacion/` | Servidor y datos simulados (solo con `VITE_USAR_SIMULACION=1`); `territoriosSimulados.ts` es un extracto generado de `territorios.json`; `entrenamientoSimulado.ts` y `clusterSimulado.ts` imitan `/train`, `/ejecuciones`, `/metrics`, los nodos y los logs. |
