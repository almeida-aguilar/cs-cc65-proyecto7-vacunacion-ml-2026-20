# Pruebas de funcionalidad y seguridad (TB2, issue #55)

Ejecutadas el 2026-12-04 contra el stack de Docker Compose
(`docker compose --profile api --profile spa up -d --build`) con los shards de
`data/prueba` (20 000 filas reales, 10 000 por nodo), siempre **a través de nginx**
(`http://localhost:3000`). Hay dos fuentes automatizadas:

- **e2e**: `python src/prueba_e2e_tb2.py` (`mise run tb2:e2e`), 18 pasos por HTTP con
  la biblioteca estándar; resultado en `reports/tb2/e2e_resultado.json`
  (2026-12-04T14:43:27Z, **18/18 PASA**).
- **capturas**: `python src/capturas_tb2.py` (`mise run tb2:capturas`), Playwright con
  Chrome sin cabeza; entra por el formulario de login como una persona y guarda
  `docs/capturas/tb2/*.png`; resultado en `reports/tb2/capturas_resultado.json`
  (2026-12-04T09:45:17-05:00, **10/10 PASA**). Cada captura se revisó a ojo después
  de generarla.

«Paso e2e N» remite al paso N de `e2e_resultado.json`. Ninguna captura muestra un
token: el JWT queda en el `sessionStorage` del navegador y Swagger se capturó sin
autorizar.

## Pantallas

### Login (`/login`)

| Caso | Pasos | Resultado esperado | Obtenido | Evidencia |
|---|---|---|---|---|
| Formulario de acceso | Abrir `/login`, escribir el correo de analista y la contraseña | Contraseña enmascarada, selector «Ingresar como» Analista/Administrador | PASA | `docs/capturas/tb2/01_login.png` |
| Login de analista | Enviar `analista@correo.pe` con rol analista | 200 con token; la SPA entra a `/` y muestra «Analista · JWT» | PASA | Paso e2e 3; `02_panel_impacto.png` (pie del menú) |
| Login de admin | Enviar `franz.toledo@correo.pe` con rol admin | 200 con token de rol admin | PASA | Paso e2e 2; `05_entrenamiento.png` («Administrador · JWT») |
| Analista pide rol admin | Login de analista con `"rol":"admin"` | 403 «tu usuario no tiene rol administrador» | PASA | Paso e2e 13 |
| Contraseña incorrecta | Login con contraseña errónea | 401 «correo o contraseña incorrectos» | PASA | Paso e2e 17 (los primeros intentos responden 401) |

### Panel de impacto (`/`, analista)

| Caso | Pasos | Resultado esperado | Obtenido | Evidencia |
|---|---|---|---|---|
| Indicadores nacionales | Entrar como analista | 30 654 524 personas, 2 020 252 desertores, 8,69 % rural frente a 6,20 % urbano, AUC 0,878 (los mismos de `resumen.json`) | PASA | `02_panel_impacto.png` |
| Deserción por departamento y por edad y zona | Ver los dos gráficos | Top 10 de departamentos encabezado por Madre de Dios (14,6 %) y la tabla rural/urbana por edad | PASA | `02_panel_impacto.png` |
| Conexión en vivo | Mirar el indicador de la cabecera | «En vivo · /ws» (WebSocket con token) | PASA | `02_panel_impacto.png` |

### Simulador (`/simulador`, analista)

| Caso | Pasos | Resultado esperado | Obtenido | Evidencia |
|---|---|---|---|---|
| Predicción legible | 34 años, femenino, Loreto / Datem del Marañón / Cahuapanas, Sinopharm, 1.ª dosis 2021-09-14 → «Calcular riesgo» | Probabilidad, clase, origen `cálculo`, factores y contexto territorial | PASA | `03_simulador_resultado.png` (55 %, clase 1, 0,84 ms, origen cálculo) |
| Misma persona otra vez | Repetir `POST /predict/persona` | Origen `cache` | PASA | Pasos e2e 7 y 8 |
| Predicción por lote (CSV/JSON) | Subir un archivo con filas de 50 variables | Total, positivas y latencia | Manual (no automatizado: requiere elegir un archivo) | — |

### Prioridades (`/prioridades`, analista)

| Caso | Pasos | Resultado esperado | Obtenido | Evidencia |
|---|---|---|---|---|
| Filtro por departamento | Departamento = Loreto | Provincias rurales por personas por recuperar (Loreto 13 164, Mariscal Ramón Castilla 9 178…) y distritos por tasa con ≥ 500 personas (Balsapuerto 40,7 %…) | PASA | `04_prioridades_loreto.png`; cifras iguales a `docs/respuesta_impacto_social.md` |
| Exportar CSV | Botón «Exportar CSV» | Descarga de las filas visibles | Manual (descarga del navegador) | — |

### Entrenamiento (`/entrenamiento`, admin)

| Caso | Pasos | Resultado esperado | Obtenido | Evidencia |
|---|---|---|---|---|
| Entrenamiento distribuido | Admin → «Iniciar entrenamiento distribuido» (10 épocas, lote 1024) | 202; progreso por WebSocket; ejecución «Terminada» con 2 nodos y 20 000 filas; curva de pérdida | PASA | `05_entrenamiento.png`; pasos e2e 5 y 6 |
| Segundo entrenamiento mientras otro corre | Lanzar uno de 300 épocas por API y pulsar «Iniciar» en la SPA | 409; aviso «Ya hay un entrenamiento en curso» y se sigue mostrando el que corre | PASA | `06_entrenamiento_409.png`; paso e2e 16 |
| Analista sin acceso | Analista abre `/entrenamiento` | Pantalla «Sin permisos»; el menú no muestra Entrenamiento ni Clúster | PASA | `10_analista_sin_admin.png` |

### Clúster (`/cluster`, admin)

| Caso | Pasos | Resultado esperado | Obtenido | Evidencia |
|---|---|---|---|---|
| Clúster sano | Abrir `/cluster` | 2/2 nodos activos, topología, origen de las predicciones | PASA | `07_cluster_sano.png`; paso e2e 9 |
| Caída de un nodo | `docker compose stop nodo2` | nodo-2 «Caído: no responde», 1/2 activos; la predicción sigue respondiendo | PASA | `08_cluster_caido.png`; paso e2e 10 |
| Recuperación | `docker compose start nodo2` | Vuelve a `healthy` | PASA | Paso e2e 11; `docker_compose_ps.txt` |

### Documentación (`/api/docs`)

| Caso | Pasos | Resultado esperado | Obtenido | Evidencia |
|---|---|---|---|---|
| Swagger UI | Abrir `http://localhost:3000/api/docs` | Todas las rutas del contrato agrupadas, candados en las protegidas | PASA | `09_swagger.png` |

## Políticas de seguridad

| Política | Caso | Pasos | Resultado esperado | Obtenido | Evidencia |
|---|---|---|---|---|---|
| 401 | Sin token | `GET /impacto/resumen`, `GET /catalogos`, `POST /predict/persona`, `GET /auth/yo`, `GET /metrics` sin `Authorization` | 401 | PASA | Pasos e2e 4 y 12 |
| 401 | Token alterado | Cambiar el último carácter de la firma | 401 en `/auth/yo` y `/metrics` | PASA | Paso e2e 12 |
| 401 | `alg: none` con rol admin inyectado | Token sin firma con `"alg":"none"` y `"rol":"admin"` | 401 | PASA | Paso e2e 12 |
| 403 | Analista en rutas de admin | Token de analista en `/metrics`, `POST /train`, `/ejecuciones`, `/admin/logs`, `/admin/escalamiento` | 403 (y 200 en `/predicciones`, que es de analista); admin recibe 200 | PASA | Pasos e2e 4 y 13 |
| 403 | Analista en la SPA | Abrir `/entrenamiento` | Pantalla «Sin permisos» | PASA | `10_analista_sin_admin.png` |
| 409 | Entrenamiento concurrente | Dos `POST /train` seguidos | 202 y luego 409 | PASA | Paso e2e 16; `06_entrenamiento_409.png` |
| 429 | Login | Intentos fallidos seguidos desde la misma IP | 429 con `Retry-After` al superar 10/min (contando los logins previos de la prueba) | PASA | Paso e2e 17: `[401 ×7, 429]`, `Retry-After` 44 s |
| 429 | Límite general | Ráfaga de `GET /health` | 429 con `Retry-After` al superar 600/min por IP | PASA | Paso e2e 18: 429 en la petición 342 de la ráfaga (la ventana ya contaba ~258 previas), `Retry-After` 35 s |
| CORS | Origen no permitido | Preflight `OPTIONS /predict/persona` con `Origin: http://sitio-ajeno.example` | 403 sin `Access-Control-Allow-Origin` | PASA | Paso e2e 14 |
| CORS | Origen permitido | El mismo preflight con `Origin: http://localhost:3000` | 204 con `Access-Control-Allow-Origin: http://localhost:3000` | PASA | Paso e2e 14 |
| CORS | GET simple ajeno | `GET /health` con origen ajeno | Sin `Access-Control-Allow-Origin` | PASA | Paso e2e 14 |
| `/ws` | Sin token | Handshake WebSocket a `/ws` | 401 | PASA | Paso e2e 15 |
| `/ws` | Token alterado | Handshake con firma cambiada | 401 | PASA | Paso e2e 15 |
| `/ws` | Origen ajeno | Token válido con `Origin` ajeno | 403 | PASA | Paso e2e 15 |
| `/ws` | Válido | Token válido desde `http://localhost:3000` | 101 Switching Protocols | PASA | Paso e2e 15; indicador «En vivo · /ws» en las capturas |
| Logs | El token de `/ws` no queda en logs | Revisar `docker_logs.txt` | Sin `eyJ` ni `token=` | PASA | `grep -c "eyJ\|token=" reports/tb2/docker_logs.txt` → 0 |

## Resumen

- **Automatizadas:** 18/18 pasos e2e y 10/10 capturas PASAN. En total, 34 casos de
  esta tabla PASAN y ninguno FALLA.
- **Manuales:** 2 casos que dependen del navegador (subir un archivo al
  simulador por lote y la descarga de «Exportar CSV»); no se ejecutaron en esta
  evaluación.
- **Capturas pendientes:** ninguna. Las 10 de `docs/capturas/tb2/` se tomaron en
  esta sesión contra el stack real. Las capturas anteriores del modo simulado se
  apartaron en `docs/capturas/tb2/simulado/` y no se versionan.

## Observaciones y hallazgos

1. **Lote de 30 filas por `localhost` (IPv6) ≈ 50 ms.** No es un defecto de la API:
   el reenvío IPv6 de Docker Desktop añade unos 48 ms a los cuerpos grandes en
   conexiones reutilizadas; por `127.0.0.1` el mismo lote tarda 1,59 ms
   (mediana). Detalle en `latencia_resumen.md`. Las peticiones de una sola
   persona no se ven afectadas, y todo sigue por debajo de 100 ms.
2. **Resolución del reloj en Windows (~0,52 ms).** Las latencias de 1-2 ms están
   cuantizadas; `cmd/latencia` ahora reporta `resolucion_reloj_ms`.
3. **Formato de `internal/cache/redis.go`.** El `gofmt` de Go 1.22 (el de CI)
   pedía alinear un comentario que el `gofmt` local (Go 1.27) aceptaba. Se
   corrigió (solo espacios) y `vet_gofmt.txt` queda en 0 problemas reales.
4. **Pantalla de entrenamiento: «Mejor época» y «AUC validación» muestran «—».**
   El entrenamiento distribuido de la API no usa un conjunto de validación por
   época (lo explica la propia pantalla bajo la curva), así que no hay mejor
   época ni AUC que mostrar. Es coherente con el diseño (ver
   `docs/respuesta_impacto_social.md`, Limitaciones), pero conviene ocultar esas
   dos tarjetas o rotularlas «no aplica» para no sugerir un dato faltante.
   No se cambió la SPA.
5. **Umbral 0,50 en la API frente a 0,48 de referencia.** El modelo que entrena
   `POST /train` usa el umbral por defecto 0,50; el 0,48 de
   `reports/go/completo_metricas.json` lo eligió `cmd/entrenar` con la mitad de
   validación. No es un error, pero el informe debe aclarar cuál umbral usa
   cada cifra.
