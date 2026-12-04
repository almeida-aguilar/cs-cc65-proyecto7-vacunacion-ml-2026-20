# Contrato de la API para el TB2

Este documento fija los endpoints, los cuerpos JSON y los eventos de WebSocket que
consume la SPA (`spa/`). El backend (Go) y el frontend (React) se desarrollan en
paralelo contra este contrato; cualquier cambio se acuerda aquí primero y luego se
refleja en `internal/api/openapi.yaml`.

Convenciones heredadas de la PC4: errores siempre como `{"error": "..."}`, cabecera
`X-Latencia-ms` en todas las respuestas, nombres de campos en español y `snake_case`.

## 1. Despliegue y origen único

- La SPA se sirve con nginx en el puerto **3000**. nginx redirige:
  - `/api/*` → `http://api:8080/*` (quita el prefijo `/api`).
  - `/ws` → `http://api:8080/ws` (con cabeceras `Upgrade` y `Connection`).
- En desarrollo, `vite.config.ts` hace el mismo proxy hacia `http://localhost:8080`.
- El frontend llama siempre a rutas relativas: `/api/...` y `/ws`.

## 2. Autenticación y roles (issue #48)

Roles: `analista` y `admin`.

| Ruta | Acceso |
|---|---|
| `GET /health`, `GET /docs`, `GET /openapi.yaml`, `POST /auth/login`, `OPTIONS *` | público |
| `GET /auth/yo`, `POST /predict`, `POST /predict/persona`, `GET /catalogos`, `GET /impacto/*`, `GET /predicciones`, `GET /ws` | `analista` o `admin` |
| `POST /train`, `GET /metrics`, `GET /ejecuciones`, `GET /ejecuciones/{id}`, `GET /ejecuciones/{id}/metricas`, `GET /admin/*` | solo `admin` |

- Cabecera `Authorization: Bearer <token>`. En `/ws` el token va en `?token=<token>`
  (el navegador no permite cabeceras en WebSocket).
- Sin token o token inválido/expirado → **401**. Rol insuficiente → **403**.
- JWT HS256 firmado con `JWT_SECRETO`. Claims: `sub` (correo), `nombre`, `rol`, `iat`, `exp`.
  Duración `JWT_DURACION` (por defecto `8h`).
- CORS: solo los orígenes de `ORIGENES_PERMITIDOS` (coma; por defecto
  `http://localhost:3000,http://localhost:5173`).
- Límite de peticiones por IP: `LIMITE_PETICIONES` por minuto (por defecto 600);
  `POST /auth/login` admite 10 por minuto. Al superarlo → **429** con `Retry-After`.

### `POST /auth/login`

```json
// petición
{ "correo": "camila.ibarra@correo.pe", "contrasena": "••••", "rol": "admin" }
// 200
{
  "token": "eyJhbGciOi...",
  "expira": "2026-12-04T12:00:00Z",
  "usuario": { "correo": "camila.ibarra@correo.pe", "nombre": "Camila Ibarra",
               "rol": "admin", "iniciales": "CI" }
}
```

`rol` es opcional (el selector «Ingresar como» de la pantalla de login). Si se pide
`admin` y el usuario es `analista` → **403** `"tu usuario no tiene rol administrador"`.
Credenciales incorrectas → **401** `"correo o contraseña incorrectos"` (mismo mensaje
en ambos casos).

### `GET /auth/yo` → `200 { "usuario": { ... } }` (mismo objeto que en el login).

Usuarios de prueba (creados por `cmd/seed`, contraseña en `SEED_CONTRASENA`):
`ivan.almeida@correo.pe`, `camila.ibarra@correo.pe`, `franz.toledo@correo.pe` (admin) y
`analista@correo.pe` (analista).

## 3. Catálogos y predicción legible (issue #49)

### `GET /catalogos`

```json
{
  "departamentos": [
    { "nombre": "LORETO", "etiqueta": "Loreto",
      "provincias": [
        { "nombre": "DATEM DEL MARANON", "etiqueta": "Datem del Marañón",
          "zona_rural": true, "pct_rural": 0.71,
          "distritos": [ { "nombre": "CAHUAPANAS", "etiqueta": "Cahuapanas" } ] }
      ] }
  ],
  "fabricantes": ["PFIZER", "SINOPHARM", "ASTRAZENECA", "MODERNA", "DESCONOCIDO", "OTRO"],
  "sexos": ["FEMENINO", "MASCULINO"],
  "fecha_inicio_campana": "2021-02-09",
  "fecha_corte": "2025-11-30"
}
```

`nombre` es el valor normalizado que se envía a la API (mayúsculas, sin tildes);
`etiqueta` es el texto para mostrar.

### `POST /predict/persona`

```json
// petición
{ "edad": 34, "sexo": "FEMENINO", "departamento": "LORETO",
  "provincia": "DATEM DEL MARANON", "distrito": "CAHUAPANAS",
  "fabricante": "SINOPHARM", "fecha_primera_dosis": "2021-09-14" }
// 200
{
  "probabilidad": 0.67, "clase": 1, "umbral": 0.48, "latencia_ms": 1.06,
  "origen": "calculo", "ejecucion_id": "ej-1130",
  "persona": { "edad": 34, "sexo": "FEMENINO", "departamento": "LORETO",
               "provincia": "DATEM DEL MARANON", "distrito": "CAHUAPANAS",
               "zona_rural": true, "fabricante": "SINOPHARM",
               "fecha_primera_dosis": "2021-09-14", "grupo_etario": "30-39" },
  "factores": [
    { "variable": "te_distrito", "etiqueta": "Tasa histórica del distrito", "aporte": 0.81 }
  ],
  "contexto": {
    "distrito":     { "tasa": 0.403, "personas": 1861, "ranking_nacional": 3 },
    "provincia":    { "tasa": 0.197, "personas": 38664 },
    "departamento": { "tasa": 0.129, "personas": 412345 },
    "nacional":     { "tasa": 0.0659 }
  }
}
```

- La API arma el vector de 50 variables en el orden de `data/modelo/columnas.json` con
  las tablas de `internal/impacto/datos/` y aplica el modelo vigente (el escalador
  va dentro del modelo).
- `factores`: las 5 variables con mayor |peso × valor estandarizado|, con signo
  (positivo = sube el riesgo).
- Validación → **400** con mensaje claro (territorio inexistente, edad fuera de 0–110,
  fecha fuera de `[fecha_inicio_campana, fecha_corte]`, fabricante inválido).
- Sin modelo → **503**. Misma caché Redis / respaldo MongoDB que `POST /predict`.
- Publica en `/ws` un evento `prediccion` con `datos.persona` (ver §6).

## 4. Impacto social (issue #50)

### `GET /impacto/resumen`

```json
{
  "personas": 30654524, "desertores": 2020252, "tasa": 0.0659,
  "rural":  { "personas": 4756338,  "tasa": 0.0869 },
  "urbana": { "personas": 25898186, "tasa": 0.0620 },
  "riesgo_relativo": 1.40, "diferencia_pp": 2.49, "ic95_pp": [2.46, 2.52],
  "modelo_referencia": { "auc": 0.878, "sensibilidad": 0.814, "umbral": 0.48 },
  "por_edad_zona": [ { "grupo": "0-4", "tasa_urbana": 0.573, "tasa_rural": 0.505, "razon": 0.88 } ],
  "por_fabricante": [ { "fabricante": "MODERNA", "personas": 632, "tasa": 0.821 } ],
  "por_trimestre": [ { "trimestre": "2021T1", "personas": 123, "tasa": 0.005 } ]
}
```

### `GET /impacto/territorios`

Parámetros: `nivel` = `departamento` | `provincia` | `distrito` (obligatorio),
`departamento` (filtro opcional), `zona` = `rural` | `urbana` (opcional),
`orden` = `tasa` | `por_recuperar` (por defecto `tasa`), `limite` (por defecto 25, máx. 2000),
`min_personas` (por defecto 0).

```json
{
  "nivel": "provincia", "promedio_nacional": 0.0659,
  "items": [
    { "departamento": "LORETO", "provincia": "LORETO", "distrito": null,
      "etiqueta": "Loreto", "personas": 60178, "desertores": 13164, "tasa": 0.219,
      "zona_rural": true, "pct_rural": 0.62, "por_recuperar": 13164,
      "prioridad": "alta" }
  ]
}
```

`por_recuperar` = desertores. `prioridad`: `alta` si `por_recuperar ≥ 7000`,
`media` si `≥ 1500`, si no `baja`. En nivel `departamento`, `pct_rural` es la proporción
de personas en provincias rurales.

Campos añadidos en la implementación (#50): `total` (territorios que pasan los filtros,
antes de `limite`) y `sin_censo: true` solo en las provincias/distritos sin dato del Censo
(Madre de Dios). Orden siempre de mayor a menor (desempate: más personas). Parámetro
inválido o `departamento` inexistente → **400**.

## 5. Administración (issues #50 y #53)

- `GET /ejecuciones?limite=20` → `{ "items": [Ejecucion] }` (más recientes primero).
- `GET /ejecuciones/{id}` → `Ejecucion` (404 si no existe).
- `GET /ejecuciones/{id}/metricas` → `{ "ejecucion": Ejecucion, "metricas": [Metrica] }` (404 si no existe).
- `GET /predicciones?limite=50` (analista o admin, máx. 200) → `{ "items": [Prediccion] }`, las más
  recientes primero, para el historial de la SPA. `Prediccion` = `{ id, ejecucion_id, entrada, hash_entrada,
  probabilidad, clase, umbral, latencia_ms, origen, fecha }`.
- `GET /admin/logs?limite=200` → `{ "items": [ { "fecha": "...", "origen": "api", "mensaje": "..." } ] }`
  (orden cronológico; `origen` `api` o `cluster` para los cambios de estado de los nodos).
- `GET /admin/escalamiento` → filas de `reports/pc4/escalamiento_cluster*.csv`:
  `{ "items": [ { "nodos": 1, "nucleos_por_nodo": "todos", "segundos": 0.777, "speedup": 1.0, "perdida_final": 0.2147 } ] }`.
- `GET /metrics` (ya existe) agrega:
  - `cluster.nodos_detalle`: `[ { "id": "nodo-1", "direccion": "nodo1:9001", "estado": "healthy" | "caido" | "desconocido", "filas": 599653, "cpu_pct": 74.0, "memoria_mb": 120.5, "goroutines": 18, "ultimo_latido": "..." } ]`
    (además `direccion_estado`, `segundos_activo` y `error` si el último sondeo falló; `ultimo_latido` es `null` hasta la primera respuesta)
  - `api.latencia.serie`: últimas 100 latencias de `/predict` en ms.
  - `evaluacion_referencia`: contenido de `reports/go/completo_metricas.json` (AUC 0.878, matriz de la mitad de prueba).

### Telemetría de los nodos

Cada nodo (`cmd/nodo`) expone además `GET /estado` por HTTP en `PUERTO_ESTADO`
(por defecto 9101), sin tocar el protocolo TCP de `logreg`:

```json
{ "id": "nodo-1", "filas": 599653, "cpu_pct": 74.0, "memoria_mb": 120.5, "goroutines": 18, "segundos_activo": 812.3 }
```

La API consulta los nodos cada 5 s (una goroutine por nodo, tiempo máximo 1 s) y
guarda el último estado de cada uno. `cpu_pct` es el porcentaje de CPU del proceso sobre
todos los núcleos (0–100), medido cada 2 s; ver `docs/api.md`. La dirección HTTP sale del mismo host de
`NODOS` con el puerto de estado (`NODOS_ESTADO` permite fijarlas explícitamente).

## 6. Eventos de WebSocket (`/ws?token=...`)

Forma común: `{ "tipo": "...", "fecha": "RFC3339", "datos": { ... } }`.

| tipo | datos |
|---|---|
| `conectado` | instantánea de la API (igual que `metricas`) |
| `metricas` | cada 5 s: `infoAPI` + `nodos_detalle` |
| `prediccion` | `probabilidad`, `clase`, `umbral`, `latencia_ms`, `origen` y, si vino de `/predict/persona`, `persona` |
| `prediccion_lote` | `total`, `positivas`, `latencia_ms` |
| `inicio` | `Ejecucion` |
| `progreso` | `Metrica` (época, pérdida, nodos, duracion_ms, validacion?) |
| `fin` | `{ ejecucion, evaluacion }` |
| `error` | `Ejecucion` con `error` |
| `log` | `{ origen, mensaje }` |

## 7. Pantallas de la SPA (diseño de Figma)

| Ruta | Pantalla Figma | Rol | Datos |
|---|---|---|---|
| `/login` | 01 · Inicio de sesión | público | `POST /auth/login` |
| `/` | 02 · Panel de impacto | analista | `/impacto/resumen`, `/impacto/territorios?nivel=departamento&limite=10`, eventos `prediccion` |
| `/simulador` | 03 · Simulador de riesgo | analista | `/catalogos`, `POST /predict/persona`, `POST /predict` (lote) |
| `/entrenamiento` | 04 · Entrenamiento distribuido | admin | `POST /train`, `/ejecuciones`, eventos `inicio/progreso/fin/error`, `/metrics` |
| `/prioridades` | 05 · Prioridades rurales | analista | `/impacto/territorios` (provincia rural por `por_recuperar`, distrito por `tasa` con `min_personas=500`, departamento) |
| `/cluster` | 06 · Clúster y métricas | admin | `/metrics`, `/admin/escalamiento`, `/admin/logs`, eventos `metricas` y `log` |
