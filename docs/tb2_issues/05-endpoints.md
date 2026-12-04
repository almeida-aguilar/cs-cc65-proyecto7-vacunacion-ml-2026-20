🌐 [API] Endpoints para la SPA: impacto, historial, ejecuciones y clúster
etiquetas: enhancement

## Objetivo (TB2)
Exponer lo que consumen las pantallas de la SPA.

## Criterios de aceptación
- [ ] `GET /impacto/resumen` y `GET /impacto/territorios?nivel=departamento|provincia|distrito&departamento=`.
- [ ] `GET /ejecuciones`, `GET /ejecuciones/{id}` y `GET /ejecuciones/{id}/metricas` (MongoDB).
- [ ] `GET /predicciones?limite=` (últimas predicciones).
- [ ] `/metrics` con detalle por nodo: dirección, activo, filas, tiempo de cómputo del último paso.
- [ ] Buffer circular de logs (últimas 200 líneas) en `GET /admin/logs` y evento `log` por `/ws`.
- [ ] Todo documentado en `openapi.yaml` y probado con `-race`.

## Dependencias
{{02}}, {{03}}.
