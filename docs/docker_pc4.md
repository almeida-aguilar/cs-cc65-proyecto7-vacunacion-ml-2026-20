# Docker Compose del clúster ML (PC4)

> El despliegue completo del TB2 (SPA, API, nodos, MongoDB, Redis y seed, con
> healthchecks, puertos restringidos y prueba de extremo a extremo) está en
> [docker_tb2.md](docker_tb2.md). Esta guía cubre solo el clúster del PC4.

Una sola imagen (`vacunas-ml:local`, definida en el `Dockerfile` de la raíz)
contiene todos los programas de `./cmd` compilados en `/app/bin`; cada servicio
solo cambia el `command`. Las variables salen de `.env` (copia `.env.example`).

## Servicios y red

```mermaid
flowchart LR
    subgraph red["red bridge cluster-ml"]
        mongo[(mongo:27017)]
        redis[(redis:6379)]
        seed[seed<br/>one-shot]
        nodo1[nodo1:9001]
        nodo2[nodo2:9001]
        coord[coordinador<br/>perfil entrenamiento]
        api[api:8080<br/>perfil api]
    end
    seed -->|inserta datos| mongo
    coord -->|TCP JSON| nodo1
    coord -->|TCP JSON| nodo2
    api --> mongo
    api --> redis
    api -->|TCP JSON| nodo1
    api -->|TCP JSON| nodo2
    host((host)) -.->|127.0.0.1:27018| mongo
    host -.->|127.0.0.1:6379| redis
    host -.->|127.0.0.1:8080| api
```

| Servicio | Imagen | Puerto host → contenedor | Volumen | Healthcheck |
|---|---|---|---|---|
| `mongo` | `mongo:7` | `127.0.0.1:${MONGO_PUERTO_HOST:-27018}` → 27017 | `mongo-datos` | `mongosh --quiet --eval "db.adminCommand('ping')"` |
| `seed` | `vacunas-ml:local` | — | `./reports/go` (solo lectura) | — (termina con código 0) |
| `redis` | `redis:7-alpine` | `127.0.0.1:${REDIS_PUERTO_HOST:-6379}` → 6379 | `redis-datos` (AOF) | `redis-cli ping` |
| `nodo1` | `vacunas-ml:local` | — (internos 9001 y 9101) | `./data/prueba` → `/datos` (ro) | `nc -z 127.0.0.1 9001` y `GET :9101/estado` |
| `nodo2` | `vacunas-ml:local` | — (internos 9001 y 9101) | `./data/prueba` → `/datos` (ro) | `nc -z 127.0.0.1 9001` y `GET :9101/estado` |
| `coordinador` | `vacunas-ml:local` | — | `./reports/pc4` | — (perfil `entrenamiento`) |
| `api` | `vacunas-ml:local` | `127.0.0.1:${PUERTO_API:-8080}` → 8080 | `modelo-api` | `GET /health` (perfil `api`) |
| `spa` | `vacunas-spa:local` | `${PUERTO_SPA:-3000}` → 80 | — | `GET /` (perfil `spa`, ver [docker_tb2.md](docker_tb2.md)) |

## Levantar

```bash
cp .env.example .env            # una sola vez; genera JWT_SECRETO (docs/docker_tb2.md)
mise run data:prueba            # genera data/prueba/nodo1.csv y nodo2.csv (rama feature/evidencias-32)
mise run docker:up              # = docker compose up -d --build
mise run docker:ps
```

`data/prueba/nodo{1,2}.csv` no se versionan y los genera la tarea
`data:prueba` (issue #32). Sin ellos los nodos no arrancan. Para una prueba
manual basta con dos CSV numéricos con cabecera y la columna `deserto` (0/1)
al final.

Para comprobar la semilla:

```bash
docker compose exec mongo mongosh --quiet vacunas_prueba --eval "db.prediccion.countDocuments()"
mise run docker:mongo           # mongosh interactivo
```

## Entrenar contra los nodos

```bash
mise run docker:entrenar
```

Ejecuta el coordinador (perfil `entrenamiento`) y escribe en `reports/pc4/`
`docker_servidor.json` (versionable) y `modelo_docker.json` (ignorado por git).
El coordinador recibe `-peso-positivo ${PESO_POSITIVO:-12.43}`: 12.43 es
`negativos/positivos` del train, el mismo peso de la clase positiva usado en
PC3. Se cambia en `.env`.

El servicio no se levanta con `up`: solo con `run --rm`.

## Activar la API y la SPA

```bash
docker compose --profile api --profile spa up -d --build --wait
```

Variables, puertos y verificación en [docker_tb2.md](docker_tb2.md). Compose
exige `JWT_SECRETO` en `.env` también para los comandos del clúster (se
valida al leer el archivo completo).

## Conflicto con `mise run db:up`

`db:up` crea un contenedor llamado `vacunas-mongo` en el puerto host 27017.
Compose publica su Mongo en **27018** y no fija `container_name`, así que
ambos pueden convivir. Usa uno u otro: `db:up` para desarrollo con
`go run ./cmd/seed`, Compose para el clúster completo.

## Evidencias

```bash
docker compose ps -a        > reports/pc4/docker_compose_ps.txt
docker compose logs nodo1 nodo2 coordinador > reports/pc4/docker_logs.txt
```

Se versionan solo los `.txt` y `docker_servidor.json`; nunca `data/`, `.env`
ni `modelo_*.json`. Para limpiar: `mise run docker:down` (conserva volúmenes) o `mise run tb2:limpiar` (borra volúmenes).
