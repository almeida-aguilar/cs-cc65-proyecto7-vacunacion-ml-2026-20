# Evidencias del TB2

Archivos que respaldan el informe final: despliegue con Docker Compose
(issue #54) y evaluación experimental (issue #55). Todo se ejecuta desde la
raíz del repo con el stack levantado (`mise run tb2:up`, ver
[docs/docker_tb2.md](../../docs/docker_tb2.md)) y, salvo lo indicado, **a través
de nginx** (`http://localhost:3000/api`), que es la ruta real del usuario. Aquí
solo se versiona texto, JSON y Markdown; las capturas están en
`docs/capturas/tb2/`. Todos los archivos de esta carpeta se regeneraron el
2026-12-04 en Windows 11 + Docker Desktop (WSL2), con el hardware que describe
`latencia_resumen.md`.

Antes de medir: `.env` copiado de `.env.example` con un `JWT_SECRETO` propio (no
se versiona) y los shards `data/prueba/nodo{1,2}.csv` con
`python src/generar_datos_prueba.py --entrada ../data/modelo/train_raw.csv`
(primeras 20 000 filas reales; `mise run data:prueba` si los datos están en `data/modelo/`).

| Archivo | Qué prueba | Cómo se genera | Estado |
|---|---|---|---|
| `latencia_predict_persona.txt` | `POST /predict/persona` con 200 peticiones por escenario (cálculo, caché Redis, caché vaciada → MongoDB, caché con 8 concurrentes): mediana, p95, p99, máximo, errores y origen | `mise run tb2:latencia` (`python src/medir_latencia_tb2.py`) | ✅ |
| `latencia_predict.txt` | `POST /predict` (vector de 50 variables) en los mismos escenarios, más un lote de 30 filas por `localhost` y por `127.0.0.1` | Igual que la anterior | ✅ |
| `latencia_resumen.md` | Tabla comparativa, hardware, cómo se separan los escenarios, resolución del reloj y comparación con 100 ms | Lo escribe `medir_latencia_tb2.py` | ✅ |
| `latencia/<nombre>.json` | Resumen JSON de cada corrida (`cmd/latencia -nombre`); el CSV por petición queda fuera de git | Lo escribe `cmd/latencia` | ✅ |
| `race_test.txt` | `go test -race -count=1 ./...` completo, en Linux con Go 1.22, con fecha | `mise run tb2:race` (`python src/verificar_go_tb2.py`; usa `docker run golang:1.22`) | ✅ |
| `vet_gofmt.txt` | `go vet ./...` y `gofmt -l ./cmd ./internal`, separando los avisos que solo se deben a CRLF | `mise run tb2:race` (o `python src/verificar_go_tb2.py --sin-race`) | ✅ |
| `impacto_resultados.json` | Cifras de la respuesta de impacto social (brecha rural/urbana con IC 95 %, edad, fabricante, prioridades, escenarios supuestos) | `mise run tb2:impacto` (`python src/analisis_impacto.py --verificar-doc`) | ✅ |
| `pruebas_funcionales.md` | Casos por pantalla y por política de seguridad con resultado PASA/FALLA y evidencia | Redactado a partir de `e2e_resultado.json`, `capturas_resultado.json` y las capturas | ✅ |
| `e2e_resultado.json` | Prueba de extremo a extremo (18 pasos: flujo completo, caída de nodo, 401, 403, CORS, `/ws`, 409 y 429) | `mise run tb2:e2e` (`python src/prueba_e2e_tb2.py`) | ✅ |
| `capturas_resultado.json` | Recorrido automatizado de la SPA (Playwright + Chrome sin cabeza) que produce `docs/capturas/tb2/*.png` | `mise run tb2:capturas` (`python src/capturas_tb2.py`; necesita `pip install playwright`) | ✅ |
| `docker_compose_ps.txt` | Estado de los contenedores: todos `healthy` y `seed` en `Exited (0)` | `docker compose --profile api --profile spa ps -a` | ✅ |
| `docker_logs.txt` | Últimas 200 líneas por servicio (sin secretos ni tokens) | `docker compose --profile api --profile spa logs --no-color --tail 200 <servicio>` | ✅ |
| `build_tiempos.txt` | Tiempo del build en frío y con caché, y tamaño de las imágenes | `docker compose ... build --no-cache` y `up -d --build --wait` tras `down -v` | ✅ |

## Orden recomendado

Los pasos comparten el límite de 600 peticiones por minuto e IP y el de 10
logins por minuto, así que se ejecutan uno tras otro:

1. `mise run tb2:race` (no usa el stack; ocupa la CPU, no lo corras a la vez que la latencia).
2. `mise run tb2:latencia` (entrena un modelo nuevo y espera 61 s entre corridas).
3. `mise run tb2:e2e` (sus dos últimos pasos dejan la IP bloqueada hasta un minuto).
4. Espera un minuto y ejecuta `mise run tb2:capturas` (detiene y vuelve a levantar `nodo2`).
5. `mise run tb2:impacto` (no usa el stack).
6. `docker compose --profile api --profile spa ps -a` y los logs.

## Notas

- **Corridas de prueba:** usa `--carpeta` fuera del repo o nombres que empiecen
  por `prueba_` (`reports/tb2/prueba_*` está en `.gitignore`, igual que las capturas `docs/capturas/tb2/fallo_*`).
- **Sin secretos:** ningún archivo contiene tokens; `cmd/latencia` recibe el
  token por la variable `API_TOKEN` y los textos lo muestran como
  `<token de analista>`. Las capturas se toman entrando por el formulario, así
  que el JWT no aparece en pantalla.
- **Hallazgos** de esta evaluación (IPv6 de Docker Desktop, resolución del reloj
  en Windows, formato de `internal/cache/redis.go`): ver `latencia_resumen.md`,
  `vet_gofmt.txt` y la sección final de `pruebas_funcionales.md`.
