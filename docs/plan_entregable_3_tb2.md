# Plan del entregable 3 (TB2)

**Fecha de planificación:** 03/12/2026. **Fecha límite:** confirmar con el docente
(el enunciado indica 29/11/2026, 23:30; la sustentación es en la semana 15).

El TB2 cierra el trabajo final: la interfaz web (Parte D), su integración segura con
la API, la evaluación experimental que responde la pregunta de impacto social, el
informe final en Word y el video. Las partes A, B y C ya están implementadas (PC3 y PC4).

## 1. Alcance exigido por el enunciado

| Requerimiento TB2 | Issue | Evidencia |
|---|---|---|
| Desarrollo FrontEnd Web (diseño adecuado a UX para usuario final) | 06, 07, 08 | `spa/`, capturas en `docs/capturas/tb2/` |
| Integrar el frontend con la API concentradora (políticas de seguridad) | 03, 04, 05 | JWT, roles, CORS, límite de peticiones, `openapi.yaml` |
| Evaluación experimental (datos de prueba, pruebas de funcionalidad, impacto social) | 02, 10 | `reports/tb2/`, sección del informe |
| Despliegue con Docker Compose: UI, API, clúster ML y bases de datos | 09 | `docker compose ps`, recorrido de extremo a extremo |
| Documentación final (incluye PC3 y PC4 con correcciones) | 11 | `1ACC0065_TB2_202620_Informe_UXXXXXXXX.docx` |
| Video de máximo 6 minutos | 12 | Enlace en el informe y el README |
| Subir cambios a GitHub, Kanban, reporte de participación | todos | Git Flow, tablero, Anexo B |

Rúbrica de Interfaz (5 puntos): framework UI, menú de opciones, configuración desde
la UI, resultados en tiempo real, buena experiencia de usuario, SPA que muestre
resultados e impacto social.

## 2. Decisión de framework

**React 18 + TypeScript + Vite.** El enunciado pide una SPA y menciona Angular o React
como ejemplos; el backend sigue íntegramente en Go.

- Vite genera una SPA estática que nginx sirve en un contenedor pequeño.
- Se descartó Next.js: está orientado a renderizado en servidor y a rutas de API en
  Node, que duplicarían la API de Go; toda la UI depende del navegador (WebSocket,
  gráficos, mapa, JWT).
- Librerías: React Router, TanStack Query, Tailwind + shadcn/ui, Recharts, Leaflet
  (GeoJSON del Perú), React Hook Form + Zod.

## 3. Arquitectura objetivo

```mermaid
flowchart LR
    U[Navegador] -->|HTTP :3000| NG[nginx + SPA React]
    NG -->|/api/* proxy| API[API Go / Coordinador :8080]
    NG -->|/ws proxy| API
    API <-->|TCP JSON por línea| N1[Nodo ML 1]
    API <-->|TCP JSON por línea| N2[Nodo ML 2]
    API --> M[(MongoDB: usuarios, ejecuciones, métricas, predicciones)]
    API --> R[(Redis: caché de predicciones y pesos)]
```

nginx sirve la SPA y redirige `/api` y `/ws` a la API: el navegador ve un único origen.

## 4. Pantallas de la SPA

| Ruta | Rol | Contenido | Endpoints |
|---|---|---|---|
| `/login` | todos | Usuario y contraseña | `POST /auth/login` |
| `/` | usuario | Cifras clave y pregunta de impacto social | `GET /impacto/resumen` |
| `/impacto` | usuario | Mapa por departamento/provincia, rankings rurales, brecha por edad | `GET /impacto/territorios` |
| `/prediccion` | usuario | Formulario legible, probabilidad, variables influyentes | `POST /predict/persona`, `GET /catalogos` |
| `/priorizacion` | usuario | Distritos ordenados por riesgo y desertores estimados | `GET /impacto/territorios` |
| `/historial` | usuario | Últimas predicciones | `GET /predicciones` |
| `/admin/entrenamiento` | admin | Hiperparámetros, curva de pérdida en vivo, matriz de confusión | `POST /train`, `/ws` |
| `/admin/ejecuciones` | admin | Ejecuciones pasadas y comparación | `GET /ejecuciones` |
| `/admin/cluster` | admin | Nodos, latencia, CPU, memoria, logs en vivo | `GET /metrics`, `/ws` |

## 5. Paquetes de trabajo

| WP | Issue | Entregable | Depende de | *Definition of done* |
|---|---|---|---|---|
| 1 | 01 | Plan e issues | — | Este documento, issues `tb2` en el tablero, `docs/tareas_tb2.md` |
| 2 | 02 | Tablas de codificación e impacto | datos locales | JSON versionados y vector de `prueba-p1` reproducido |
| 3 | 03 | JWT y seguridad | — | 401/403/429 probados con `-race` |
| 4 | 04 | `/predict/persona` | 02 | Latencia < 100 ms, explicación de variables |
| 5 | 05 | Endpoints de la SPA | 02, 03 | Documentados en `openapi.yaml` |
| 6 | 06 | Base de la SPA | 03 | Login, rutas por rol, Docker + nginx |
| 7 | 07 | Pantallas de usuario | 04, 05, 06 | Las 5 pantallas con datos reales |
| 8 | 08 | Panel de administrador | 05, 06 | Curva de pérdida en vivo por WebSocket |
| 9 | 09 | Compose completo | 06, 07, 08 | 7 servicios healthy, recorrido completo |
| 10 | 10 | Evaluación experimental | 09 | `reports/tb2/` y respuesta de impacto social |
| 11 | 11 | Informe Word | 10 | Estructura oficial y anexos |
| 12 | 12 | Video | 09 | ≤ 6 min, tres integrantes |

Responsables sugeridos (ajustar en el tablero):

- **Ivan Almeida:** WP1, WP6, WP7.
- **Camila Ibarra:** WP3, WP4, WP5 (continuidad con la API de la PC4).
- **Franz Toledo:** WP2 (si tiene los datos completos), WP8, WP9, WP10.
- **Todos:** WP11 y WP12.

Ramas `feature/<slug>-<numero>` desde `develop`; PR a `develop` con `Closes #N`;
integración final `develop → main` con el tag `tb2-final`.

## 6. Cronograma (por días desde el inicio)

| Día | Acción |
|---|---|
| D1 | Issues y plan (WP1). En paralelo: WP2 (datos), WP3 (JWT), WP6 (base de la SPA). |
| D2 | WP4 y WP5 en la API; WP6 terminado con login real. |
| D3 | WP7 y WP8 (pantallas). |
| D4 | WP9 (Compose completo) y WP10 (evidencias). |
| D5 | WP11 (informe) y WP12 (video). Revisión cruzada y entrega. |

**Plan de contingencia:** si falta tiempo, priorizar login, predicción, impacto,
entrenamiento en vivo y clúster. Historial, ejecuciones y priorización pueden
simplificarse a tablas.

## 7. Convenciones de evidencia

- `reports/tb2/`: `docker compose ps`, logs, latencia, `race_test.txt`.
- `docs/capturas/tb2/`: capturas de cada pantalla con nombre `<issue>_<pantalla>.png`.
- Un punto no se considera terminado si no tiene evidencia versionada.
