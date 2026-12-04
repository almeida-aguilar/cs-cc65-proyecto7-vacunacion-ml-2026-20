# Despliegue completo con Docker Compose (TB2, issue #54)

Un solo comando levanta la SPA VacunaRisk, la API, los 2 nodos ML, MongoDB,
Redis y la carga inicial (`seed`). Esta guía es para el sistema completo; el
clúster del PC4 por sí solo (sin API ni SPA) está en
[docker_pc4.md](docker_pc4.md).

## Topología

```mermaid
flowchart LR
    navegador((Navegador)) -->|":3000 (público)"| spa
    subgraph red["red bridge cluster-ml"]
        spa["spa · nginx<br/>/ → estáticos<br/>/api/* y /ws → api:8080"]
        api["api:8080<br/>JWT, roles, límite por IP"]
        mongo[(mongo:27017)]
        redis[(redis:6379)]
        seed["seed<br/>una vez, sale con 0"]
        nodo1["nodo1<br/>:9001 TCP · :9101 /estado"]
        nodo2["nodo2<br/>:9001 TCP · :9101 /estado"]
    end
    spa --> api
    api --> mongo
    api --> redis
    api -->|"TCP logreg (POST /train)"| nodo1
    api -->|"TCP logreg"| nodo2
    api -.->|"GET /estado cada 5 s"| nodo1
    api -.->|"GET /estado"| nodo2
    seed -->|usuarios y datos de ejemplo| mongo
    local((host 127.0.0.1)) -.->|8080| api
    local -.->|27018| mongo
    local -.->|6379| redis
```

Orden de arranque (`depends_on` con condiciones): `mongo` y `redis` sanos →
`seed` termina con código 0 y los nodos quedan sanos → `api` sana → `spa`.

| Servicio | Imagen | Puerto en el host | Healthcheck | Reinicio |
|---|---|---|---|---|
| `spa` | `vacunas-spa:local` (`spa/Dockerfile`) | `${PUERTO_SPA:-3000}` → 80, **público** | `wget http://127.0.0.1/` | `unless-stopped` |
| `api` | `vacunas-ml:local` (`Dockerfile`) | `127.0.0.1:${PUERTO_API:-8080}` → 8080 | `wget http://127.0.0.1:8080/health` | `unless-stopped` |
| `nodo1`, `nodo2` | `vacunas-ml:local` | no se publican | `nc -z 127.0.0.1 9001` **y** `wget http://127.0.0.1:9101/estado` | `unless-stopped` |
| `mongo` | `mongo:7` | `127.0.0.1:${MONGO_PUERTO_HOST:-27018}` → 27017 | `mongosh ... ping` | `unless-stopped` |
| `redis` | `redis:7-alpine` | `127.0.0.1:${REDIS_PUERTO_HOST:-6379}` → 6379 | `redis-cli ping` | `unless-stopped` |
| `seed` | `vacunas-ml:local` | — | — (debe salir con código 0) | `no` |
| `coordinador` | `vacunas-ml:local` | — | — (perfil `entrenamiento`, solo `run --rm`) | `no` |

Volúmenes con nombre: `mongo-datos`, `redis-datos` (AOF) y `modelo-api` (el
modelo que escribe `POST /train` en `/app/modelos/modelo.json`, para que
sobreviva a la recreación del contenedor de la API).

### Por qué solo la SPA es pública

La API se ejecuta con `CONFIAR_PROXY=true`: toma la IP del cliente de
`X-Real-IP`/`X-Forwarded-For`, que pone nginx. Si la API se publicara en todas
las interfaces, cualquiera en la red podría llamarla directamente con una
cabecera `X-Forwarded-For` inventada y cambiar de "IP" en cada petición,
saltándose el límite por IP (600/min y 10/min en el login). Por eso:

- la API, MongoDB y Redis solo escuchan en `127.0.0.1` del host (útiles para
  depurar, `mise run pc4:latencia` o `mongosh`, pero no accesibles desde otra máquina);
- los puertos 9001 (TCP) y 9101 (`/estado`, sin token) de los nodos no se
  publican: solo la API los usa dentro de la red `cluster-ml`;
- MongoDB y Redis no tienen contraseña: no deben exponerse fuera del host.

## Requisitos

- Docker Desktop (Windows/macOS) o Docker Engine + plugin Compose v2 (Linux).
- Los shards de prueba `data/prueba/nodo1.csv` y `data/prueba/nodo2.csv` (no
  se versionan). Se generan con `mise run data:prueba` (o `python src/generar_datos_prueba.py`).
  Si no existe `data/modelo/train_raw.csv`, los sintéticos tienen las 50 variables de
  `internal/impacto/datos/codificacion.json` (necesarias para `/predict/persona`). Los shards
  copiados de la carpeta compartida deben tener esas 50 columnas y `deserto` al final.
- Python 3 (solo biblioteca estándar) para la prueba de extremo a extremo.

## Arranque paso a paso

### Linux / macOS / Git Bash

```bash
cp .env.example .env
# Genera el secreto JWT y reemplaza el marcador de .env:
sed -i "s|^JWT_SECRETO=.*|JWT_SECRETO=$(openssl rand -base64 48)|" .env
mise run data:prueba              # o: python src/generar_datos_prueba.py
docker compose --profile api --profile spa up -d --build --wait
docker compose --profile api --profile spa ps -a
```

### Windows (PowerShell)

```powershell
Copy-Item .env.example .env
# 48 bytes aleatorios criptográficos en base64; WriteAllLines escribe UTF-8 sin BOM.
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secreto = [Convert]::ToBase64String($bytes)
[IO.File]::WriteAllLines("$PWD\.env", ((Get-Content .env) -replace '^JWT_SECRETO=.*', "JWT_SECRETO=$secreto"))
python src/generar_datos_prueba.py
docker compose --profile api --profile spa up -d --build --wait
docker compose --profile api --profile spa ps -a
```

Con mise: `mise run tb2:up` y `mise run tb2:ps`.

Al terminar, `ps` debe mostrar `mongo`, `redis`, `nodo1`, `nodo2`, `api` y `spa`
en `(healthy)` y `seed` en `Exited (0)`. Abre <http://localhost:3000>.

> Los comandos de Compose de esta guía llevan `--profile api --profile spa`:
> sin los perfiles, `ps`, `logs` o `down` no ven los servicios `api` y `spa`.

## Variables (`.env`)

`.env.example` está comentado; las más importantes:

| Variable | Por defecto | Uso |
|---|---|---|
| `JWT_SECRETO` | **obligatoria** | Secreto HS256 (≥ 32 caracteres). Si falta, Compose se detiene con el mensaje `Falta JWT_SECRETO...`; si es el marcador de `.env.example` (`CAMBIA_ESTE_SECRETO...`), la API no arranca (`cmd/api/secreto.go`) |
| `JWT_DURACION` | `8h` | Vigencia de los tokens |
| `ORIGENES_PERMITIDOS` | `http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173` | Orígenes CORS y del WebSocket |
| `ORIGEN_SPA` | vacío | Origen público adicional de la SPA (p. ej. `http://192.168.1.20:3000`), se añade a `ORIGENES_PERMITIDOS` |
| `LIMITE_PETICIONES` | `600` | Peticiones por IP y minuto |
| `SEED_CONTRASENA` | `vacunarisk2026` | Contraseña de los usuarios de prueba |
| `PUERTO_SPA` | `3000` | Puerto público de la SPA (si lo cambias, añade el origen con `ORIGEN_SPA`) |
| `PUERTO_API`, `MONGO_PUERTO_HOST`, `REDIS_PUERTO_HOST` | `8080`, `27018`, `6379` | Puertos en `127.0.0.1` del host |
| `NODOS`, `NODOS_ESTADO` | `nodo1:9001,nodo2:9001`, vacío | Nodos TCP y su `/estado` (vacío = mismo host con el puerto 9101) |
| `EPOCAS`, `LOTE`, `PESO_POSITIVO` | `10`, `1024`, `12.43` | Hiperparámetros por defecto de `POST /train` y del coordinador |

`JWT_SECRETO` se valida al interpolar todo el archivo, así que también lo
necesitan `docker compose up` (solo clúster) y el perfil `entrenamiento`; con
el `.env` copiado de `.env.example` basta para ellos.

## Usuarios

El servicio `seed` hace un upsert (idempotente) de los usuarios de prueba con
`SEED_CONTRASENA`: `franz.toledo@correo.pe`, `ivan.almeida@correo.pe` y
`camila.ibarra@correo.pe` (admin) y `analista@correo.pe` (analista). Para
cambiar la contraseña, edita `SEED_CONTRASENA` en `.env` y vuelve a ejecutar
solo los usuarios:

```bash
docker compose run --rm seed /app/bin/seed -mongo mongodb://mongo:27017 -base vacunas_prueba -solo-usuarios
```

## Entrenar

La API arranca sin modelo (`/health` → `modelo_cargado: false`) hasta el primer
entrenamiento; `POST /predict/persona` responde 503 mientras tanto.

> Los shards de prueba de **10 columnas** (generados con una versión anterior de
> `src/generar_datos_prueba.py`) no sirven: el modelo tiene 10 variables y `/predict/persona`
> necesita las 50 de `internal/impacto/datos/codificacion.json`, así que responde 503 aunque
> ya haya entrenado. Para corregirlo, baja el stack con sus volúmenes
> (`docker compose --profile api --profile spa --profile entrenamiento down -v`), regenera los
> shards con `python src/generar_datos_prueba.py` (50 variables, semilla 42, ~8 % de positivos),
> vuelve a levantar el stack y entrena de nuevo.

- Desde la SPA: pantalla **Entrenamiento** (rol admin; issue #53).
- Por API, con un token de admin:

  ```bash
  TOKEN=$(curl -s localhost:3000/api/auth/login -H 'Content-Type: application/json' \
    -d '{"correo":"franz.toledo@correo.pe","contrasena":"vacunarisk2026","rol":"admin"}' | jq -r .token)
  curl -s localhost:3000/api/train -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"epocas":5}'
  curl -s "localhost:3000/api/ejecuciones?limite=1" -H "Authorization: Bearer $TOKEN"
  ```

- La prueba de extremo a extremo entrena con 3 épocas. Con los shards de prueba (20 000 filas,
  2 nodos) el paso 5 tarda unos 2 s en esta máquina; ese tiempo incluye el sondeo cada 2 s.
- Con el coordinador de línea de comandos (PC4): `mise run docker:entrenar`.

El modelo queda en el volumen `modelo-api` y se vuelve a cargar al reiniciar la API.

## Prueba de extremo a extremo

```bash
python src/prueba_e2e_tb2.py          # o: mise run tb2:e2e
```

Recorre, a través de nginx (`--base http://localhost:3000/api`): `/health`,
login de admin y analista, 403 del analista en `/metrics` y `/train`,
`POST /train` (3 épocas) hasta que la ejecución termina en `/ejecuciones`,
métricas por época, `POST /predict/persona` dos veces (`calculo` y luego
`cache`), 2 nodos `healthy` en `/metrics`, `docker compose stop nodo2` (pasa a
`caido` y la predicción sigue respondiendo) y `docker compose start nodo2`.
Imprime PASA/FALLA por paso y guarda `reports/tb2/e2e_resultado.json`.
Opciones: `--epocas`, `--contrasena`, `--sin-caida`, `--salida`.

## Logs

```bash
docker compose --profile api --profile spa logs -f api           # un servicio
docker compose --profile api --profile spa logs --tail 200       # todos
```

La API registra los cambios de estado de los nodos (`[cluster] nodo-2 ... no
responde`); también se ven en `GET /admin/logs`. nginx registra `/ws` sin la
query string para no dejar el token en los logs.

## Bajar y limpiar

```bash
docker compose --profile api --profile spa down        # conserva volúmenes (usuarios, modelo, caché)
docker compose --profile api --profile spa down -v     # borra también mongo-datos, redis-datos y modelo-api
docker image rm vacunas-ml:local vacunas-spa:local     # opcional: borra las imágenes locales
```

Con mise: `mise run docker:down` (conserva volúmenes) y `mise run tb2:limpiar` (`down -v`).

## nginx y WebSocket

- `/api/*` → `http://api:8080/*` (sin el prefijo) y `/ws` → `http://api:8080/ws`
  con `Upgrade`/`Connection`.
- `Host` se reenvía como `$http_host` (host **y puerto**): la API acepta un
  WebSocket si su `Origin` está en `ORIGENES_PERMITIDOS` o coincide con el host
  de la petición. Con `$host` se perdía el puerto y un origen no listado como
  `http://equipo-lan:3000` era rechazado aunque fuera la propia SPA.
- `resolver 127.0.0.11` + `proxy_pass` con variable: nginx resuelve `api` en
  cada petición, arranca aunque la API no exista y sigue funcionando si su
  contenedor se recrea con otra IP. Además `depends_on: service_healthy` hace
  que la SPA solo arranque con la API sana.
- CSP estricta para la SPA (`script-src 'self'`, fuentes locales,
  `connect-src 'self' ws: wss:`). Solo `/api/docs` (Swagger UI, que se carga de
  unpkg.com con un script en línea) tiene una CSP propia más permisiva.
- Swagger: <http://localhost:3000/api/docs> (o <http://localhost:8080/docs>
  desde el host). El selector **Servers** ofrece la API directa y `/api`.

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `required variable JWT_SECRETO is missing a value` | No hay `.env` o falta la variable: copia `.env.example` y genera el secreto |
| `api` reinicia con `JWT_SECRETO todavía tiene el valor de ejemplo` | Reemplaza el marcador `CAMBIA_ESTE_SECRETO...` en `.env` |
| `api` reinicia con `el secreto JWT debe tener al menos 32 bytes` | Usa `openssl rand -base64 48` (64 caracteres) |
| `nodo1`/`nodo2` `unhealthy` o salen con `no se pudo cargar el fragmento` | Faltan `data/prueba/nodo{1,2}.csv`: `mise run data:prueba` |
| `seed` con código distinto de 0 y la API no arranca | Mira `docker compose logs seed`; suele ser MongoDB aún iniciando: `docker compose --profile api --profile spa up -d` de nuevo |
| `Bind for 127.0.0.1:6379 failed: port is already allocated` | Otro Redis/Mongo local: cambia `REDIS_PUERTO_HOST` o `MONGO_PUERTO_HOST` en `.env` |
| `/predict/persona` → 503 | Aún no hay modelo: entrena (sección anterior). Si ya entrenaste, el modelo tiene 10 variables porque los shards son de 10 columnas: regenera con `python src/generar_datos_prueba.py`, baja con `down -v` y vuelve a entrenar |
| `up --wait` termina con código 1 y `container vacunas-ml-coordinador-1 exited (0)` | Es normal con `--profile entrenamiento`: el coordinador entrena una vez (`restart: "no"`) y sale con 0. Revisa con `ps -a`. Además reescribe `reports/pc4/docker_servidor.json`, que está versionado: restáuralo con `git checkout -- reports/pc4/docker_servidor.json` si no quieres el cambio |
| La SPA muestra «sin conexión» en `/ws` al entrar por otra IP o puerto | Añade ese origen en `ORIGEN_SPA` (o en `ORIGENES_PERMITIDOS`) y recrea la API: `docker compose --profile api --profile spa up -d api` |
| 429 en el login tras varios intentos | Límite de 10 por minuto e IP; espera el `Retry-After` |
| `no such service: api` en `logs`/`ps` | Faltan los perfiles: añade `--profile api --profile spa` |
| En Windows, los cambios de `.env` no se aplican | Compose lee `.env` al ejecutar: vuelve a correr `up -d` (recrea los servicios afectados) |

## Evidencias (`reports/tb2/`)

| Archivo | Contenido | Cómo se genera |
|---|---|---|
| `docker_compose_ps.txt` | Estado de los contenedores, todos `healthy` y `seed` en `Exited (0)` | `docker compose --profile api --profile spa ps -a` |
| `docker_logs.txt` | Últimas 200 líneas por servicio (sin secretos ni tokens) | `docker compose --profile api --profile spa logs --no-color --tail 200 <servicio>` |
| `e2e_resultado.json` | Resultado de la prueba de extremo a extremo | `python src/prueba_e2e_tb2.py` |
| `build_tiempos.txt` | Tiempo del build en frío y con caché, y tamaño de las imágenes | `docker compose ... build --no-cache` y `up -d --build --wait` tras `down -v` |

La evaluación experimental del issue #55 (latencias por nginx, `go test -race`,
pruebas funcionales y de seguridad, impacto social y capturas en
`docs/capturas/tb2/`) añade más archivos a esta carpeta; el índice completo,
con el comando exacto de cada uno, está en
[reports/tb2/README.md](../reports/tb2/README.md).
