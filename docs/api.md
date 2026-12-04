# API REST + WebSocket (PC4)

Código en `internal/api` (lógica) y `cmd/api` (ejecutable). Contrato OpenAPI en `internal/api/openapi.yaml`, servido en `/openapi.yaml` y como Swagger UI en **`/docs`**.

## Endpoints

Todas las rutas exigen `Authorization: Bearer <token>` salvo las marcadas como públicas; el token se obtiene con `POST /auth/login` (detalles en [seguridad.md](seguridad.md)).

| Método y ruta | Acceso | Qué hace |
|---|---|---|
| `POST /auth/login` | público | `{"correo","contrasena","rol"?}` → `{"token","expira","usuario":{correo,nombre,rol,iniciales}}`. 401 con el mismo mensaje si el correo o la contraseña fallan; 403 si se pide `admin` y el usuario es analista; 10 intentos/min por IP |
| `GET /auth/yo` | analista o admin | `{"usuario":{...}}` con los datos del token |
| `GET /health` | público | Estado, si hay modelo, nº de variables, nodos configurados |
| `GET /catalogos` | analista o admin | Departamento → provincia → distrito (`nombre` normalizado y `etiqueta` para mostrar; ruralidad de la provincia), fabricantes, sexos y rango de fechas (#49) |
| `POST /predict/persona` | analista o admin | Predicción a partir de datos legibles (edad, sexo, territorio, fabricante, fecha de 1.ª dosis): probabilidad, clase, persona normalizada, 5 `factores` y `contexto` territorial (#49, ver abajo) |
| `POST /predict` | analista o admin | Una persona `{"entrada":[...]}` o un lote `{"columnas":[...],"filas":[[...],...]}` (máx. 1000; `columnas` opcional). Son 50 variables sin escalar, en el orden de `data/modelo/columnas.json`. Una persona devuelve probabilidad, clase, umbral, latencia y origen (`calculo`/`cache`); un lote devuelve `predicciones` en el mismo orden, `total`, `positivas` y la latencia del lote |
| `POST /train` | solo admin | Entrena en los nodos ML por TCP (hiperparámetros opcionales). Responde `202` con el ID; solo uno a la vez (`409` si ya hay otro) |
| `GET /metrics` | solo admin | Modelo vigente, clúster (nodos, entrenando), API (mediana/p95 de latencia, goroutines, memoria), última ejecución, métricas por época y evaluación |
| `GET /ws?token=...` | analista o admin | WebSocket con eventos JSON: `conectado`, `prediccion`, `prediccion_lote`, `inicio`, `progreso`, `fin`, `error`, `metricas` (cada 5 s, con `nodos_detalle`) y `log` |
| `GET /impacto/resumen`, `GET /impacto/territorios`, `GET /predicciones` | analista o admin | Impacto social e historial (TB2 #50, ver abajo) |
| `GET /ejecuciones`, `GET /ejecuciones/{id}`, `GET /ejecuciones/{id}/metricas`, `GET /admin/logs`, `GET /admin/escalamiento` | solo admin | Administración y telemetría (TB2 #50, ver abajo) |
| `GET /docs`, `GET /openapi.yaml` | público | Swagger UI (botón **Authorize** para el token) y especificación |

Los errores son siempre `{"error": "..."}` con el código HTTP adecuado (400, 401, 403, 409, 429, 503). Cada respuesta incluye la cabecera `X-Latencia-ms`; los 429 incluyen `Retry-After`. CORS solo para los orígenes de `ORIGENES_PERMITIDOS` (por defecto `http://localhost:3000` y `http://localhost:5173`), con `Vary: Origin`. Límite de 600 peticiones por minuto e IP (`LIMITE_PETICIONES`).

## Cómo funciona en Go

```mermaid
flowchart LR
    C[Postman / SPA] -->|HTTP| H[Handler]
    H -->|RLock, solo lectura| M[(Modelo en memoria)]
    H -->|canal con búfer| Q[cola de predicciones]
    Q --> W[goroutine de persistencia] --> DB[(MongoDB)]
    W -.-> R[(Redis)]
    H -.->|consulta antes de calcular| R
    H -->|POST /train| T[goroutine de entrenamiento]
    T -->|TCP| N[Nodos ML]
    T -->|AlProgreso| HUB[hub]
    H -->|/predict| HUB
    HUB -->|un canal por cliente| WS[clientes /ws]
```

- **Modelo compartido:** `sync.RWMutex`. Muchas lecturas (`/predict`) y una sola escritura al terminar un entrenamiento. El modelo es de solo lectura al predecir, así que se usa fuera del cerrojo.
- **Lotes:** `filas` usa `Modelo.ProbabilidadLote`, que reparte las filas entre goroutines (cada una escribe en su propio rango de la salida, sin mutex). Es el formato que genera `mise run data:prueba` (`data/prueba/predicciones.json`), así que `mise run pc4:latencia` funciona sin parámetros. No consulta la caché y avisa por WebSocket con un solo evento `prediccion_lote`.
- **`/predict` no espera a la base de datos:** envía la predicción a un canal con búfer (1024) y una goroutine la guarda en Mongo/caché. Si la cola se llena, se descarta el registro y se cuenta (`predicciones_descartadas`) antes que frenar la respuesta.
- **Un entrenamiento a la vez:** `atomic.Bool` con `CompareAndSwap`. El entrenamiento corre en su propia goroutine y usa `internal/coordinador` (parameter server por TCP).
- **WebSocket:** un hub con un canal con búfer por cliente; si un cliente es lento se le descarta el evento en vez de bloquear a quien publica. Una sola goroutine escribe por conexión (requisito de `gorilla/websocket`).
- **Cierre ordenado:** `http.Server.Shutdown`, luego `Servidor.Cerrar()` (cancela, vacía la cola y espera a las goroutines).
- **Redis (#31):** `internal/cache` implementa `api.Cache`: `/predict` consulta Redis, luego MongoDB (`origen` `cache`/`mongo`/`calculo`) y guarda los pesos del modelo. Ver [redis.md](redis.md).
- **Seguridad (#48):** middlewares CORS → límite por IP → JWT con roles. Verificar el token es un HMAC en memoria y el limitador solo toma un `sync.Mutex` un instante, así que `/predict` sigue sin esperar a la base de datos. Ver [seguridad.md](seguridad.md).

## Ejecutar

```bash
mise run db:up                                   # MongoDB
# nodos ML (en otras terminales; cada uno con su fragmento de datos)
go run ./cmd/nodo -servidor :9001 -nodo nodo-1 -csv data/modelo/train_raw.csv -max-filas 50000
go run ./cmd/nodo -servidor :9002 -nodo nodo-2 -csv data/modelo/train_raw.csv -max-filas 50000
go run ./cmd/seed -mongo mongodb://localhost:27017 -base vacunas -solo-usuarios   # usuarios de prueba (SEED_CONTRASENA)
mise run api -nodos localhost:9001,localhost:9002 -mongo mongodb://localhost:27017
# sin MongoDB (solo desarrollo): mise run api -usuarios-desarrollo
```

```bash
curl localhost:8080/health
TOKEN=$(curl -s localhost:8080/auth/login -H 'Content-Type: application/json'   -d '{"correo":"franz.toledo@correo.pe","contrasena":"vacunarisk2026","rol":"admin"}' | jq -r .token)
curl -X POST localhost:8080/train -H "Authorization: Bearer $TOKEN" -d '{"epocas":6,"lote":1024}'
curl -H "Authorization: Bearer $TOKEN" localhost:8080/metrics
mise run data:prueba                             # crea data/prueba/predicciones.json (lote de 30 filas)
mise run pc4:latencia -correo analista@correo.pe -contrasena vacunarisk2026   # o -token $TOKEN
```

En Postman: primero `POST http://localhost:8080/auth/login`; luego `POST http://localhost:8080/predict` con Authorization → Bearer Token, Body → raw → JSON `{"entrada": [ ...50 números... ]}`. El tiempo de respuesta aparece arriba a la derecha (captura para #32).

## Predicción legible: `GET /catalogos` y `POST /predict/persona` (#49)

Contrato en [contrato_api_tb2.md](contrato_api_tb2.md) §3. La API arma el vector de 50 variables con `internal/impacto` (`codificacion.go`, tablas embebidas de `internal/impacto/datos/`, reglas en [datos_impacto.md](datos_impacto.md)) y aplica el modelo vigente.

- **Normalización:** territorio, sexo y fabricante se pasan a mayúsculas, sin tildes (Ñ → N) y con espacios colapsados; `"Datem del Marañón"` y `"DATEM DEL MARANON"` son lo mismo. La respuesta devuelve los valores normalizados.
- **Validación → 400** con `{"error": "..."}`: campo faltante, departamento/provincia/distrito inexistente (o provincia de otro departamento), edad fuera de 0–110, fecha mal formada o fuera de `[2021-02-09, 2025-11-30]`, sexo o fabricante fuera del catálogo. Sin modelo, o con un modelo que no usa las 50 variables de `columnas.json` → 503.
- **Factores:** `peso × (valor − media) / desviación` con el escalador del propio modelo; las 5 de mayor valor absoluto, con signo (positivo sube el riesgo) y una etiqueta en español.
- **Contexto:** tasa y personas del distrito, provincia y departamento, y la tasa nacional, de `territorios.json`; `ranking_nacional` es el puesto del distrito por tasa entre los 1885 (1 = la más alta; los empates comparten puesto).
- **Caché, MongoDB y WebSocket:** la clave de caché es el hash del vector, la misma que `/predict`; el guardado va por la misma cola asíncrona y se publica un evento `prediccion` con `datos.persona`.

```bash
curl -H "Authorization: Bearer $TOKEN" localhost:8080/catalogos | jq '.departamentos | length'   # 25
curl -X POST localhost:8080/predict/persona -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json'   -d '{"edad":34,"sexo":"FEMENINO","departamento":"LORETO","provincia":"DATEM DEL MARANON","distrito":"CAHUAPANAS","fabricante":"SINOPHARM","fecha_primera_dosis":"2021-09-14"}'
# error de validación (400)
curl -X POST localhost:8080/predict/persona -H "Authorization: Bearer $TOKEN"   -d '{"edad":34,"sexo":"FEMENINO","departamento":"CAJAMARCA","provincia":"DATEM DEL MARANON","distrito":"CAHUAPANAS","fabricante":"SINOPHARM","fecha_primera_dosis":"2021-09-14"}'
# {"error":"la provincia \"DATEM DEL MARANON\" no pertenece al departamento \"CAJAMARCA\" (está en LORETO)"}
# latencia (docs/ejemplos/persona-p1.json es la persona de prueba-p1 en datos legibles)
go run ./cmd/latencia -url http://localhost:8080/predict/persona -cuerpo docs/ejemplos/persona-p1.json   -correo analista@correo.pe -contrasena vacunarisk2026 -n 200 -salida reports/pc4/prueba_persona
```

## Pruebas

`mise run test:api` (con `-race`): todas las pruebas obtienen un token con un helper (`tokenDePrueba`); además 401/403/429, login, CORS y WebSocket con y sin token (ver [seguridad.md](seguridad.md)); validación de entradas, predicción y persistencia, 200 predicciones concurrentes, caché, Swagger, métricas, `/catalogos` y `/predict/persona` (vector de prueba-p1, factores, validaciones, caché compartida con `/predict`, evento WebSocket y peticiones concurrentes), 409/400/503 y **entrenamiento de extremo a extremo con 2 nodos TCP reales** con progreso por WebSocket.
`mise run test:api` (con `-race`): todas las pruebas obtienen un token con un helper (`tokenDePrueba`); además 401/403/429, login, CORS y WebSocket con y sin token (ver [seguridad.md](seguridad.md)); validación de entradas, predicción y persistencia, 200 predicciones concurrentes, caché, Swagger, métricas, 409/400/503 y **entrenamiento de extremo a extremo con 2 nodos TCP reales** con progreso por WebSocket.

## Endpoints para la SPA (TB2 #50)

Especificación en las secciones 4 a 6 de [contrato_api_tb2.md](contrato_api_tb2.md).

| Ruta | Detalle |
|---|---|
| `GET /impacto/resumen` | `internal/impacto/datos/resumen.json` embebido (`go:embed`), tal cual. |
| `GET /impacto/territorios` | `nivel` obligatorio; `departamento`, `zona`, `orden` (`tasa`/`por_recuperar`), `limite` (25, máx. 2000), `min_personas`. Ordena de mayor a menor (desempate: más personas). Agrega `total` (antes del límite) y `sin_censo` en Madre de Dios. Parámetro inválido o departamento inexistente → 400. Lógica en `internal/impacto/consultas.go`: los JSON se leen una vez y luego solo se consultan (sin mutex). |
| `GET /ejecuciones?limite=20` | Más recientes primero (máx. 100). `GET /ejecuciones/{id}` devuelve la ejecución; `/metricas` añade sus métricas por época. 404 si no existe. |
| `GET /predicciones?limite=50` | Últimas predicciones guardadas (máx. 200), más recientes primero. Lee el repositorio: no afecta a `/predict`. |
| `GET /admin/logs?limite=200` | Búfer circular de las últimas 200 líneas del `Log` de la API (`origen` `api`) y de los cambios de estado de los nodos (`cluster`), en orden cronológico. Cada línea se emite también como evento `log` por `/ws`. |
| `GET /admin/escalamiento` | Filas de `escalamiento_cluster*.csv` con `speedup` = segundos de 1 nodo de la misma serie ÷ segundos. |
| `GET /metrics` | Además de lo anterior: `cluster.nodos_detalle`, `api.latencia.serie` (últimas 100 latencias de `/predict`, en orden) y `evaluacion_referencia` (`reports/go/completo_metricas.json`). |

**Telemetría de los nodos.** Cada `cmd/nodo` sirve `GET /estado` en `PUERTO_ESTADO` (flag `-puerto-estado`, 9101 por defecto; 0 lo desactiva) con `{id, filas, cpu_pct, memoria_mb, goroutines, segundos_activo}`, en un servidor HTTP aparte del TCP de `logreg`. `cpu_pct` = Δ(tiempo de CPU usuario + sistema del proceso) ÷ (Δ tiempo real × núcleos) × 100, medido cada 2 s (`getrusage` en Linux/macOS, `GetProcessTimes` en Windows; la resolución de cada sistema difiere, así que los valores no son idénticos entre plataformas). La API lanza una goroutine por nodo que consulta `/estado` cada 5 s con 1 s de tiempo máximo y se detiene con el contexto del servidor; el último estado (`healthy`, `caido` o `desconocido` antes de la primera respuesta) se guarda con un mutex. La dirección es el host de `NODOS` con `PUERTO_ESTADO`, o la lista explícita de `NODOS_ESTADO` (flag `-nodos-estado`, mismo orden que `NODOS`).

**Evidencias embebidas.** `reports/` no entra en la imagen Docker, así que `internal/api/datos/` guarda copias de `reports/pc4/escalamiento_cluster.csv`, `reports/pc4/escalamiento_cluster_1core.csv` y `reports/go/completo_metricas.json` (excepciones en `.gitignore` y `.dockerignore`). Tras regenerar esos reportes, refréscalas desde la raíz:

```bash
cp reports/pc4/escalamiento_cluster*.csv reports/go/completo_metricas.json internal/api/datos/
```

```bash
TOKEN=$(curl -s localhost:8080/auth/login -H 'Content-Type: application/json' \
  -d '{"correo":"franz.toledo@correo.pe","contrasena":"vacunarisk2026","rol":"admin"}' | jq -r .token)
H="Authorization: Bearer $TOKEN"
curl -H "$H" localhost:8080/impacto/resumen
curl -H "$H" 'localhost:8080/impacto/territorios?nivel=provincia&zona=rural&orden=por_recuperar&limite=10'
curl -H "$H" 'localhost:8080/impacto/territorios?nivel=distrito&departamento=LORETO&min_personas=500'
curl -H "$H" 'localhost:8080/ejecuciones?limite=5'
curl -H "$H" localhost:8080/ejecuciones/ej-000001/metricas
curl -H "$H" 'localhost:8080/predicciones?limite=20'
curl -H "$H" 'localhost:8080/admin/logs?limite=50'
curl -H "$H" localhost:8080/admin/escalamiento
curl -H "$H" localhost:8080/metrics | jq '.cluster.nodos_detalle, .api.latencia.serie'
curl localhost:9101/estado                       # telemetría directa de un nodo
```
