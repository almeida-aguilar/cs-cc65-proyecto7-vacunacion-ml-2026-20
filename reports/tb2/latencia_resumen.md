# Latencia de la API a través de nginx (TB2 #55)

Generado por `python src/medir_latencia_tb2.py` (`mise run tb2:latencia`) entre 2026-12-04T09:33:33-05:00 y 2026-12-04T09:43:03-05:00. Cada corrida: 200 peticiones medidas tras 3 de calentamiento, con token de analista, contra `http://localhost:3000/api` (SPA nginx → API). La latencia es la del cliente: desde que se envía la petición hasta leer la respuesta completa (incluye nginx, la red de Docker y el reenvío de puertos de Docker Desktop).

## Resultados

| Ruta | Escenario | Origen observado | Exitosas/n | Errores | Mediana (ms) | p95 (ms) | p99 (ms) | Máximo (ms) | Mediana < 100 ms | p99 < 100 ms |
|---|---|---|---|---|---|---|---|---|---|---|
| `POST /predict/persona` | 1.ª llamada de cada persona (cálculo, sin caché) (`persona_calculo`) | calculo 200 | 200/200 | 0 | 1,51 | 2,52 | 2,76 | 3,37 | sí | sí |
| `POST /predict/persona` | Repetición: caché Redis (`persona_cache`) | cache 200 | 200/200 | 0 | 1,05 | 1,54 | 1,77 | 1,90 | sí | sí |
| `POST /predict/persona` | Caché vaciada (FLUSHDB): fallback a MongoDB (`persona_mongo`) | mongo 200 | 200/200 | 0 | 1,51 | 2,23 | 2,52 | 2,55 | sí | sí |
| `POST /predict/persona` | Caché Redis con 8 peticiones concurrentes ×8 (`persona_cache_c8`) | cache 200 | 200/200 | 0 | 1,78 | 6,38 | 8,82 | 9,61 | sí | sí |
| `POST /predict` | 1.ª llamada de cada vector (cálculo, sin caché) (`predict_calculo`) | calculo 200 | 200/200 | 0 | 1,18 | 1,83 | 1,94 | 2,19 | sí | sí |
| `POST /predict` | Repetición: caché Redis (`predict_cache`) | cache 200 | 200/200 | 0 | 0,98 | 1,41 | 1,67 | 1,92 | sí | sí |
| `POST /predict` | Caché vaciada (FLUSHDB): fallback a MongoDB (`predict_mongo`) | mongo 200 | 200/200 | 0 | 1,36 | 2,14 | 2,41 | 2,53 | sí | sí |
| `POST /predict` | Lote de 30 filas (siempre cálculo, sin caché) (`predict_lote30`) | lote (sin campo origen) | 200/200 | 0 | 49,95 | 60,02 | 60,79 | 61,01 | sí | sí |
| `POST /predict` | Lote de 30 filas por 127.0.0.1 (IPv4) (`predict_lote30_ipv4`) | lote (sin campo origen) | 200/200 | 0 | 1,59 | 2,24 | 2,88 | 4,90 | sí | sí |

Detalle de cada corrida: `latencia_predict.txt`, `latencia_predict_persona.txt` y `latencia/<nombre>.json` (el CSV por petición `latencia/<nombre>.csv` queda fuera de git).

## Cómo se separan los escenarios

- **Cálculo (1.ª llamada):** `cmd/latencia -variar` cambia un campo en cada petición (`fecha_primera_dosis` +1 día en `/predict/persona`; la edad +0,001 en el vector de `/predict`). Cada persona es nueva para el modelo recién entrenado (ejecución 6b12cf3fbf77b5bd6c81b9db: 2 nodos, 20000 filas, 0.03 s), así que no hay caché: la API codifica, calcula y encola la persistencia. «Primera llamada» significa *primera vez que se pide esa persona*, no el arranque en frío del proceso (las 3 de calentamiento no se registran).
- **Caché:** se repiten exactamente los mismos cuerpos; Redis responde (`origen = cache`).
- **Caché vaciada:** `redis-cli FLUSHDB` y se repiten; la API no encuentra la clave en Redis y la lee de MongoDB (`origen = mongo`), que además vuelve a llenar Redis. No vuelve a calcular porque la predicción ya está persistida.
- **Lote:** 30 filas en una sola petición a `/predict`; los lotes nunca consultan la caché.
- El origen de cada respuesta se comprueba con el campo `origen` (columna «Origen observado»).

## Hallazgo: `localhost` (IPv6) y cuerpos grandes

En Windows `localhost` resuelve primero a `::1`. Por IPv6, el reenvío de puertos de Docker Desktop añade ~48 ms a cada petición con un cuerpo grande (el lote de 30 filas, ~20 KB) cuando la conexión se reutiliza (keep-alive); por IPv4 (`127.0.0.1`) o con una conexión nueva no ocurre. Se comprobó a mano con curl 8.12.1 el 2026-12-04: tres POST del lote en la misma conexión tardaron 3,4 / 1,7 / 2,3 ms por `-4` y 5,0 / 48,8 / 49,9 ms por `-6`. El tiempo del servidor (`latencia_ms` de la respuesta) es < 1 ms en ambos casos, así que no es un defecto de la API ni de nginx sino del reenvío IPv6 del entorno de desarrollo; por eso el lote se mide por las dos vías (`predict_lote30` y `predict_lote30_ipv4`). Las peticiones de una persona (cuerpo < 1 KB) no se ven afectadas.

## Resolución del reloj

`cmd/latencia` mide con el reloj monotónico de Go. En esta máquina su paso típico fue de 0,52, 0,53 ms (campo `resolucion_reloj_ms` de cada JSON): en Windows el reloj avanza a saltos de ~0,5 ms. Por eso las latencias de 1-2 ms están cuantizadas a ese paso (un mínimo de 0,00 ms significa que la petición empezó y terminó dentro del mismo salto). Comparar escenarios con diferencias menores a ~0,5 ms no es concluyente; la conclusión respecto de 100 ms no cambia porque el error es dos órdenes de magnitud menor.

## Máquina

| Componente | Valor |
|---|---|
| CPU | AMD Ryzen 7 5800X 8-Core Processor (8 núcleos, 16 hilos) |
| RAM | 31,9 GB |
| SO | Microsoft Windows 11 Pro (versión 10.0.26300) |
| Docker | Docker Desktop 29.0.1, motor en WSL2 (kernel 5.15.167.4-microsoft-standard-WSL2), 16 CPU y 15,6 GB visibles para los contenedores |
| Stack | `docker compose --profile api --profile spa up -d --build` (spa nginx, api, nodo1, nodo2, mongo:7, redis:7-alpine) |

## Comparación con el límite de 100 ms

El requisito es una mediana menor que 100 ms (`cmd/latencia`, `umbral_ms`). La tabla indica para cada corrida si se cumple con la mediana y, de forma más exigente, con el p99. Las cifras son de una sola máquina de desarrollo con todo el stack en Docker Desktop; en otra máquina cambian, por eso el comando para repetirlas está arriba.
