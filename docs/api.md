# API REST + WebSocket (PC4)

Código en `internal/api` (lógica) y `cmd/api` (ejecutable). Contrato OpenAPI en `internal/api/openapi.yaml`, servido en `/openapi.yaml` y como Swagger UI en **`/docs`**.

## Endpoints

Todas las rutas exigen `Authorization: Bearer <token>` salvo las marcadas como públicas; el token se obtiene con `POST /auth/login` (detalles en [seguridad.md](seguridad.md)).

| Método y ruta | Acceso | Qué hace |
|---|---|---|
| `POST /auth/login` | público | `{"correo","contrasena","rol"?}` → `{"token","expira","usuario":{correo,nombre,rol,iniciales}}`. 401 con el mismo mensaje si el correo o la contraseña fallan; 403 si se pide `admin` y el usuario es analista; 10 intentos/min por IP |
| `GET /auth/yo` | analista o admin | `{"usuario":{...}}` con los datos del token |
| `GET /health` | público | Estado, si hay modelo, nº de variables, nodos configurados |
| `POST /predict` | analista o admin | Una persona `{"entrada":[...]}` o un lote `{"columnas":[...],"filas":[[...],...]}` (máx. 1000; `columnas` opcional). Son 50 variables sin escalar, en el orden de `data/modelo/columnas.json`. Una persona devuelve probabilidad, clase, umbral, latencia y origen (`calculo`/`cache`); un lote devuelve `predicciones` en el mismo orden, `total`, `positivas` y la latencia del lote |
| `POST /train` | solo admin | Entrena en los nodos ML por TCP (hiperparámetros opcionales). Responde `202` con el ID; solo uno a la vez (`409` si ya hay otro) |
| `GET /metrics` | solo admin | Modelo vigente, clúster (nodos, entrenando), API (mediana/p95 de latencia, goroutines, memoria), última ejecución, métricas por época y evaluación |
| `GET /ws?token=...` | analista o admin | WebSocket con eventos JSON: `conectado`, `prediccion`, `prediccion_lote`, `inicio`, `progreso`, `fin`, `error` y `metricas` (cada 5 s) |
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

## Pruebas

`mise run test:api` (con `-race`): todas las pruebas obtienen un token con un helper (`tokenDePrueba`); además 401/403/429, login, CORS y WebSocket con y sin token (ver [seguridad.md](seguridad.md)); validación de entradas, predicción y persistencia, 200 predicciones concurrentes, caché, Swagger, métricas, 409/400/503 y **entrenamiento de extremo a extremo con 2 nodos TCP reales** con progreso por WebSocket.
