# Seguridad de la API (issue #48)

Código en `internal/seguridad` (JWT, contraseñas, limitador, IP del cliente),
`internal/api/seguridad.go` (middlewares, `/auth/login`, `/auth/yo`) y
`internal/almacen` (entidad `Usuario`). La especificación que se sigue es la
sección 2 de [contrato_api_tb2.md](contrato_api_tb2.md).

## Amenazas que se cubren

| Amenaza | Medida |
|---|---|
| Uso de la API sin cuenta | Todas las rutas salvo `/health`, `/docs`, `/openapi.yaml`, `POST /auth/login` y los preflight `OPTIONS` exigen un JWT válido → **401** |
| Un analista lanza entrenamientos o ve la administración del clúster | Rol en el token; `/train`, `/metrics`, `/ejecuciones*` y `/admin/*` son solo `admin` → **403** (tabla de rutas abajo) |
| Token falsificado o modificado (p. ej. cambiar `rol` a `admin`) | Firma HMAC-SHA256 comparada en tiempo constante (`hmac.Equal`) |
| Ataque `alg: none` / confusión de algoritmos | Solo se acepta `"alg": "HS256"`; cualquier otro valor → 401 |
| Token robado usado indefinidamente | `exp` obligatorio (8 h por defecto); tolerancia de reloj de 30 s; `iat` en el futuro se rechaza |
| Robo de la base de usuarios | Solo se guarda el hash **bcrypt** (sal por usuario, costo 10); el hash nunca sale en JSON (`json:"-"`) |
| Descubrir qué correos existen | Mismo **401** `"correo o contraseña incorrectos"` para correo inexistente y contraseña incorrecta, y el mismo tiempo de respuesta (si el correo no existe se compara contra un hash ficticio) |
| Fuerza bruta de contraseñas | `POST /auth/login`: 10 intentos por minuto e IP → **429** con `Retry-After` |
| Abuso o denegación de servicio por volumen | 600 peticiones por minuto e IP en todas las rutas (`LIMITE_PETICIONES`) → **429** |
| Evadir el límite falsificando la IP | `X-Real-IP` / `X-Forwarded-For` solo se creen con `CONFIAR_PROXY=true` (API detrás de nginx); de `X-Forwarded-For` se toma la última entrada, la que añadió el proxy |
| Otra web llama a la API desde el navegador de la víctima | CORS solo para `ORIGENES_PERMITIDOS` (se eliminó el `*`), `Vary: Origin`; el preflight de un origen ajeno recibe **403** sin cabeceras CORS |
| Secuestro del WebSocket desde otra web (CSWSH) | `/ws` exige token y además `CheckOrigin` solo acepta los orígenes permitidos, el mismo origen o clientes sin `Origin` (scripts) |
| Memoria del limitador sin control | Una goroutine borra cada minuto las IP inactivas; se detiene con el `context` del servidor al cerrar |

No se cubre (fuera del alcance del curso): revocación de tokens antes de que
expiren (no hay lista negra; si se filtra un token vale hasta su `exp`, por eso
la duración es corta), recuperación de contraseña, bloqueo de cuentas y HTTPS
(lo da el proxy o el despliegue).

## Rutas y roles

| Ruta | Acceso |
|---|---|
| `GET /health`, `GET /docs`, `GET /openapi.yaml`, `POST /auth/login`, `OPTIONS *` | público |
| `GET /auth/yo`, `POST /predict`, `GET /ws` | `analista` o `admin` |
| `POST /predict/persona`, `GET /catalogos` (#49) | `analista` o `admin` |
| `GET /impacto/resumen`, `GET /impacto/territorios`, `GET /predicciones` (#50) | `analista` o `admin` |
| `POST /train`, `GET /metrics` | solo `admin` |
| `GET /ejecuciones`, `GET /ejecuciones/{id}`, `GET /ejecuciones/{id}/metricas`, `GET /admin/logs`, `GET /admin/escalamiento` (#50) | solo `admin` |

El sondeo de `GET /estado` de los nodos (#50) lo hace la API dentro de la red
del clúster; ese endpoint del nodo no lleva token porque no se publica fuera de
Docker (solo expone contadores, sin datos de personas).

## Decisiones

- **JWT HS256 con la librería estándar** (`crypto/hmac`, `crypto/sha256`,
  `encoding/base64`, `encoding/json`) en lugar de una librería de JWT: el
  formato es pequeño (cabecera.contenido.firma en base64url sin relleno), no se
  necesitan otros algoritmos y así se controla exactamente qué se valida
  (algoritmo fijo, firma, `exp`, `iat`, `sub` y `rol` obligatorios). HS256 basta
  porque quien emite y quien verifica es el mismo proceso: no hace falta
  criptografía de clave pública. El secreto debe tener al menos 32 bytes
  (RFC 7518, §3.2); con menos la API no arranca.
- **Claims:** `sub` (correo), `nombre`, `rol`, `iat`, `exp`. `/auth/yo` responde
  con los datos del token, sin consultar MongoDB.
- **Sin estado:** verificar el token es un HMAC en memoria (microsegundos). El
  middleware no consulta la base de datos ni Redis, así que **`/predict` no
  espera nada lento**; el limitador solo toma un `sync.Mutex` un instante.
- **bcrypt** (`golang.org/x/crypto/bcrypt`, costo 10, ~50-100 ms): es lento a
  propósito para encarecer los ataques de diccionario, incluye la sal en el
  hash y compara en tiempo constante. Las contraseñas de más de 72 bytes se
  rechazan (bcrypt las truncaría en silencio).
- **Roles:** `analista` y `admin`. El admin puede todo lo del analista. El
  campo opcional `rol` del login («Ingresar como») fija el rol del token: un
  analista que pide `admin` recibe **403** `"tu usuario no tiene rol
  administrador"`; un admin que pide `analista` recibe un token de analista
  (menos privilegios, coherente con la pantalla elegida en la SPA).
- **Autorización por tabla** (`reglasAcceso` en `internal/api/seguridad.go`):
  rutas públicas y de admin explícitas; **cualquier otra ruta exige token**. Por
  eso las rutas futuras del contrato (`/predict/persona`, `/catalogos`,
  `/impacto/*`, `/ejecuciones*`, `/admin/*`) ya nacen protegidas con el rol
  correcto sin tocar el middleware.
- **Limitador de ventana fija** por IP y minuto (`internal/seguridad.Limitador`):
  un mapa `IP → (inicio, cuenta)` protegido con `sync.Mutex`. Es simple y O(1);
  admite ráfagas de hasta el doble del límite en el borde de dos ventanas, lo
  que es aceptable para este caso. El login tiene un segundo limitador más
  estricto (clave aparte, la misma IP). `Retry-After` indica los segundos que
  faltan para la siguiente ventana. Los preflight `OPTIONS` no cuentan.
- **CORS** es el middleware más externo, para que la SPA también pueda leer los
  401, 403 y 429. Se exponen `X-Latencia-ms` y `Retry-After`. No se usan
  cookies, así que no se envía `Access-Control-Allow-Credentials`.
- **Token del WebSocket en el query (`/ws?token=...`)**: la API de WebSocket del
  navegador no permite añadir cabeceras como `Authorization`. Alternativas como
  cookies obligarían a protegerse de CSRF, y mandar el token en el primer
  mensaje haría que el servidor acepte conexiones anónimas. El riesgo del query
  es que la URL quede en logs: por eso el token solo se acepta en el query en
  `/ws` (en el resto de rutas se ignora), dura poco, la API no registra URLs y
  nginx debe configurarse sin `$args` en el log de `/ws`.
- **Usuarios:** colección `usuario` con índice único `correo_unico`; el correo
  se guarda en minúsculas. `cmd/seed` hace un upsert por correo (idempotente).

## Configuración

| Variable | Flag de `cmd/api` | Por defecto | Uso |
|---|---|---|---|
| `JWT_SECRETO` | `-jwt-secreto` | aleatorio (con aviso) | Secreto HS256, ≥ 32 caracteres. Sin él los tokens no sobreviven a un reinicio. La API rechaza el marcador de `.env.example` (`CAMBIA_ESTE_SECRETO...`) y en Docker Compose es obligatorio (`docs/docker_tb2.md`). Prefiere la variable: el flag se ve en la lista de procesos |
| `JWT_DURACION` | `-jwt-duracion` | `8h` | Vigencia del token |
| `ORIGENES_PERMITIDOS` | `-origenes` | `http://localhost:3000,http://localhost:5173` | Orígenes CORS, separados por comas |
| `LIMITE_PETICIONES` | `-limite-peticiones` | `600` | Peticiones por IP y minuto (el login siempre 10) |
| `CONFIAR_PROXY` | `-confiar-proxy` | `false` (`true` en Compose) | Tomar la IP de `X-Real-IP`/`X-Forwarded-For`. Actívalo solo si la API está detrás de nginx: si además se expone directo, un cliente podría falsificar su IP. Por eso Compose publica la API solo en `127.0.0.1` |
| `USUARIOS_DESARROLLO` | `-usuarios-desarrollo` | `false` | **Solo desarrollo**: sin `-mongo`, crea los usuarios de prueba en memoria |
| `SEED_CONTRASENA` | `-contrasena` (`cmd/seed`) | `vacunarisk2026` (con aviso) | Contraseña de los usuarios de prueba (`cmd/seed` y `-usuarios-desarrollo`) |

Usuarios de prueba: `ivan.almeida@correo.pe`, `camila.ibarra@correo.pe` y
`franz.toledo@correo.pe` (admin) y `analista@correo.pe` (analista).

## Probar en local

```bash
# API en memoria con usuarios de desarrollo (sin MongoDB)
go run ./cmd/api -usuarios-desarrollo -jwt-secreto "$(openssl rand -base64 48)"

# Con MongoDB: crear/actualizar solo los usuarios
SEED_CONTRASENA=vacunarisk2026 go run ./cmd/seed -mongo mongodb://localhost:27017 -base vacunas_prueba -solo-usuarios
```

```bash
TOKEN=$(curl -s localhost:8080/auth/login -H 'Content-Type: application/json' \
  -d '{"correo":"franz.toledo@correo.pe","contrasena":"vacunarisk2026","rol":"admin"}' | jq -r .token)
curl -H "Authorization: Bearer $TOKEN" localhost:8080/auth/yo
curl -H "Authorization: Bearer $TOKEN" localhost:8080/metrics
mise run pc4:latencia -correo analista@correo.pe -contrasena vacunarisk2026
```

En Swagger UI (`/docs`) usa **Authorize** con el token del login.

## Pruebas

`go test ./internal/seguridad ./internal/api ./internal/almacen`: firma y
verificación, tokens alterados, `alg: none`, expirados y tolerancia de reloj;
bcrypt; limitador con reloj falso, limpieza que se detiene con el contexto y
**accesos concurrentes** (50 goroutines sobre la misma IP nunca superan el
límite; con `-race`); 401 sin token / token inválido / expirado, 403 por rol en
`/train` y `/metrics`, tabla de acceso del contrato, login correcto e
incorrecto, 403 del rol pedido, 429 con `Retry-After`, CORS permitido y no
permitido, WebSocket con y sin token y desde un origen ajeno; usuarios con
correo único y upsert idempotente en memoria y en MongoDB (si hay `MONGO_URI`).
