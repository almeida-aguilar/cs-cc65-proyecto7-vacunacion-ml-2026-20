🐳 [DevOps] Docker Compose completo y prueba de extremo a extremo
etiquetas: enhancement

## Objetivo (TB2)
Que un solo comando levante UI, API, nodos ML, MongoDB y Redis, como pide el enunciado.

## Criterios de aceptación
- [ ] `docker compose --profile api --profile spa up -d --build` levanta los 7 servicios en estado healthy.
- [ ] Recorrido completo dentro de los contenedores: login → entrenar → ver progreso → predecir → ver métricas del clúster.
- [ ] Variables en `.env.example` (`JWT_SECRETO`, `ORIGEN_SPA`, etc.) y guía en `docs/docker_tb2.md`.
- [ ] Evidencias en `reports/tb2/` (`docker compose ps`, logs).

## Dependencias
{{06}}, {{07}}, {{08}}.
