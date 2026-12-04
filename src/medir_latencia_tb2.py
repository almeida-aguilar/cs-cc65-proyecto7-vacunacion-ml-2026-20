"""Mide la latencia de POST /predict y POST /predict/persona a través de nginx (TB2 #55).

Usa ``cmd/latencia`` contra el stack de Docker Compose ya levantado
(``http://localhost:3000/api``, la ruta real del usuario) con un token de
analista, y separa tres escenarios según el campo ``origen`` de la respuesta:

- **cálculo**: cada petición describe a una persona distinta (``-variar``), así
  que nunca está en caché y el modelo calcula la probabilidad;
- **caché**: se repiten exactamente las mismas peticiones; la respuesta sale de
  Redis;
- **MongoDB (caché vaciada)**: se vacía Redis (``FLUSHDB``) y se repiten; la API
  no encuentra la clave en Redis y la recupera de MongoDB (fallback).

Además mide la caché con 8 peticiones concurrentes en ``/predict/persona`` y un
lote de 30 filas en ``/predict`` (los lotes nunca usan caché).

Antes de medir entrena un modelo nuevo (admin, 5 épocas) para que ninguna
entrada esté ya guardada; ``--sin-entrenar`` lo omite. Entre corridas espera
``--pausa`` segundos para no chocar con el límite de 600 peticiones por minuto
e IP. Solo biblioteca estándar; necesita Go y Docker. Desde la raíz del repo:

    python src/medir_latencia_tb2.py            # o: mise run tb2:latencia

Salidas en ``reports/tb2/``: ``latencia_predict.txt``,
``latencia_predict_persona.txt``, ``latencia_resumen.md`` y, por corrida,
``latencia/<nombre>.json`` (y el CSV de detalle, que git ignora).
"""

import argparse
import json
import os
import platform
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prueba_e2e_tb2 import CORREO_ADMIN, CORREO_ANALISTA, ClienteAPI, PruebaE2E, leer_env  # noqa: E402

UMBRAL_MS = 100.0

# (archivo txt, nombre, ruta, cuerpo, campo a variar, concurrencia, vaciar Redis antes, origen esperado, escenario)
CORRIDAS = [
    ("latencia_predict_persona.txt", "persona_calculo", "/predict/persona", "docs/ejemplos/persona-p1.json",
     "fecha_primera_dosis", 1, False, "calculo", "1.ª llamada de cada persona (cálculo, sin caché)"),
    ("latencia_predict_persona.txt", "persona_cache", "/predict/persona", "docs/ejemplos/persona-p1.json",
     "fecha_primera_dosis", 1, False, "cache", "Repetición: caché Redis"),
    ("latencia_predict_persona.txt", "persona_mongo", "/predict/persona", "docs/ejemplos/persona-p1.json",
     "fecha_primera_dosis", 1, True, "mongo", "Caché vaciada (FLUSHDB): fallback a MongoDB"),
    ("latencia_predict_persona.txt", "persona_cache_c8", "/predict/persona", "docs/ejemplos/persona-p1.json",
     "fecha_primera_dosis", 8, False, "cache", "Caché Redis con 8 peticiones concurrentes"),
    ("latencia_predict.txt", "predict_calculo", "/predict", "docs/ejemplos/prueba-p1.json",
     "entrada", 1, False, "calculo", "1.ª llamada de cada vector (cálculo, sin caché)"),
    ("latencia_predict.txt", "predict_cache", "/predict", "docs/ejemplos/prueba-p1.json",
     "entrada", 1, False, "cache", "Repetición: caché Redis"),
    ("latencia_predict.txt", "predict_mongo", "/predict", "docs/ejemplos/prueba-p1.json",
     "entrada", 1, True, "mongo", "Caché vaciada (FLUSHDB): fallback a MongoDB"),
    ("latencia_predict.txt", "predict_lote30", "/predict", "data/prueba/predicciones.json",
     "", 1, False, "", "Lote de 30 filas (siempre cálculo, sin caché)"),
    # Igual que la anterior pero por IPv4 (127.0.0.1): con «localhost» Windows usa ::1 y el reenvío IPv6 de
    # Docker Desktop añade ~48 ms a los cuerpos grandes en conexiones reutilizadas (ver latencia_resumen.md).
    ("latencia_predict.txt", "predict_lote30_ipv4", "/predict", "data/prueba/predicciones.json",
     "", 1, False, "", "Lote de 30 filas por 127.0.0.1 (IPv4)"),
]


def ejecutar(comando, entorno=None):
    """Ejecuta un comando y devuelve (código, salida combinada)."""
    proceso = subprocess.run(comando, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                             encoding="utf-8", errors="replace", env=entorno)
    return proceso.returncode, proceso.stdout


def potencia_hardware():
    """Describe CPU, RAM, SO y Docker de la máquina que midió."""
    datos = {"so_python": platform.platform()}
    if platform.system() == "Windows":
        script = (
            "$c=Get-CimInstance Win32_Processor; $s=Get-CimInstance Win32_ComputerSystem; "
            "$o=Get-CimInstance Win32_OperatingSystem; "
            "[pscustomobject]@{cpu=$c.Name.Trim(); nucleos=$c.NumberOfCores; hilos=$c.NumberOfLogicalProcessors; "
            "ram_gb=[math]::Round($s.TotalPhysicalMemory/1GB,1); so=$o.Caption; version=$o.Version} | ConvertTo-Json"
        )
        codigo, salida = ejecutar(["powershell", "-NoProfile", "-Command", script])
        if codigo == 0:
            datos.update(json.loads(salida))
    codigo, salida = ejecutar(["docker", "info", "--format",
                               "{{.OperatingSystem}}|{{.KernelVersion}}|{{.NCPU}}|{{.MemTotal}}|{{.ServerVersion}}"])
    if codigo == 0:
        partes = salida.strip().split("|")
        datos["docker"] = {"sistema": partes[0], "kernel": partes[1], "cpus": int(partes[2]),
                           "memoria_gb": round(int(partes[3]) / 1024 ** 3, 1), "version": partes[4]}
    return datos


def entrenar_modelo(base, contrasena, epocas):
    """Entrena un modelo nuevo con el flujo de la prueba e2e (admin)."""
    argumentos = argparse.Namespace(base=base, contrasena=contrasena, epocas=epocas, espera_entrenamiento=300)
    prueba = PruebaE2E(argumentos)
    prueba.token_admin = prueba.login(CORREO_ADMIN, "admin")
    return prueba.entrenar()


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    raiz = Path(__file__).resolve().parent.parent
    os.chdir(raiz)
    entorno_archivo = leer_env(".env")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base", default="http://localhost:3000/api", help="API a través de nginx")
    parser.add_argument("--n", type=int, default=200, help="peticiones medidas por corrida")
    parser.add_argument("--calentamiento", type=int, default=3, help="peticiones previas no registradas")
    parser.add_argument("--pausa", type=float, default=61, help="segundos entre corridas (límite de 600/min por IP)")
    parser.add_argument("--epocas", type=int, default=5, help="épocas del modelo nuevo")
    parser.add_argument("--sin-entrenar", action="store_true", help="no entrena un modelo nuevo antes de medir")
    parser.add_argument("--carpeta", default="reports/tb2", help="carpeta de salida")
    parser.add_argument("--contrasena", default=os.environ.get("SEED_CONTRASENA") or entorno_archivo.get("SEED_CONTRASENA") or "vacunarisk2026")
    args = parser.parse_args()

    carpeta = Path(args.carpeta)
    (carpeta / "latencia").mkdir(parents=True, exist_ok=True)
    inicio = datetime.now(timezone.utc).astimezone()
    hardware = potencia_hardware()
    print("Hardware:", json.dumps(hardware, ensure_ascii=False), flush=True)

    entrenamiento = "omitido (--sin-entrenar)"
    if not args.sin_entrenar:
        entrenamiento = entrenar_modelo(args.base, args.contrasena, args.epocas)
        print("Modelo nuevo:", entrenamiento, flush=True)
        time.sleep(args.pausa)  # el login y el sondeo también cuentan para el límite por IP

    cliente = ClienteAPI(args.base)
    codigo, respuesta = cliente.pedir("POST", "/auth/login", cuerpo={"correo": CORREO_ANALISTA, "contrasena": args.contrasena, "rol": "analista"})
    if codigo != 200:
        print(f"Error: login de analista respondió {codigo}: {respuesta}")
        return 1
    entorno = {**os.environ, "API_TOKEN": respuesta["token"]}  # el token no aparece en ningún archivo

    textos, filas = {}, []
    for indice, (archivo, nombre, ruta, cuerpo, variar, concurrencia, vaciar, esperado, escenario) in enumerate(CORRIDAS):
        if indice > 0:
            time.sleep(args.pausa)
        encabezado = f"## {escenario} — {nombre}\n"
        if vaciar:
            codigo, salida = ejecutar(["docker", "compose", "exec", "-T", "redis", "redis-cli", "FLUSHDB"])
            encabezado += f"$ docker compose exec -T redis redis-cli FLUSHDB → {salida.strip()} (código {codigo})\n"
        base = args.base.replace("://localhost", "://127.0.0.1") if nombre.endswith("_ipv4") else args.base
        comando = ["go", "run", "./cmd/latencia", "-url", base + ruta, "-cuerpo", cuerpo,
                   "-n", str(args.n), "-calentamiento", str(args.calentamiento),
                   "-concurrencia", str(concurrencia), "-salida", str(carpeta / "latencia"), "-nombre", nombre]
        if variar:
            comando += ["-variar", variar]
        print(f"\n[{indice + 1}/{len(CORRIDAS)}] {escenario}", flush=True)
        codigo, salida = ejecutar(comando, entorno)
        print(salida, flush=True)
        textos.setdefault(archivo, []).append(
            encabezado + "$ API_TOKEN=<token de analista> " + " ".join(comando) + "\n" + salida + f"código de salida: {codigo}\n"
        )
        with open(carpeta / "latencia" / f"{nombre}.json", encoding="utf-8") as leido:
            resumen = json.load(leido)
        filas.append((ruta, nombre, escenario, esperado, resumen))

    fin = datetime.now(timezone.utc).astimezone()
    for archivo, partes in textos.items():
        cabecera = (f"# Latencia {archivo.removeprefix('latencia_').removesuffix('.txt').replace('_', '/')} a través de nginx (TB2 #55)\n"
                    f"inicio: {inicio.isoformat(timespec='seconds')}  fin: {fin.isoformat(timespec='seconds')}\n"
                    f"base: {args.base}  n: {args.n}  calentamiento: {args.calentamiento}  pausa entre corridas: {args.pausa:.0f} s\n"
                    f"modelo: {entrenamiento}\n\n")
        (carpeta / archivo).write_text(cabecera + "\n".join(partes), encoding="utf-8", newline="\n")

    escribir_resumen(carpeta / "latencia_resumen.md", filas, hardware, args, inicio, fin, entrenamiento)
    inesperados = [nombre for _, nombre, _, esperado, r in filas
                   if r["errores"] or (esperado and r.get("origenes", {}).get(esperado) != r["exitosas"])]
    if inesperados:
        print("Aviso: corridas con errores u origen inesperado:", ", ".join(inesperados))
        return 1
    print(f"\nListo: {carpeta / 'latencia_resumen.md'}")
    return 0


def ms(valor):
    """Milisegundos con 2 decimales y coma decimal."""
    return f"{valor:.2f}".replace(".", ",")


def escribir_resumen(ruta, filas, hardware, args, inicio, fin, entrenamiento):
    """Escribe la tabla comparativa con el hardware y la comparación con 100 ms."""
    docker = hardware.get("docker", {})
    lineas = [
        "# Latencia de la API a través de nginx (TB2 #55)",
        "",
        f"Generado por `python src/medir_latencia_tb2.py` (`mise run tb2:latencia`) entre "
        f"{inicio.isoformat(timespec='seconds')} y {fin.isoformat(timespec='seconds')}. "
        f"Cada corrida: {args.n} peticiones medidas tras {args.calentamiento} de calentamiento, con token de "
        f"analista, contra `{args.base}` (SPA nginx → API). La latencia es la del cliente: desde que se envía la "
        "petición hasta leer la respuesta completa (incluye nginx, la red de Docker y el reenvío de puertos de Docker Desktop).",
        "",
        "## Resultados",
        "",
        "| Ruta | Escenario | Origen observado | Exitosas/n | Errores | Mediana (ms) | p95 (ms) | p99 (ms) | Máximo (ms) | Mediana < 100 ms | p99 < 100 ms |",
        "|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for ruta_api, nombre, escenario, _, r in filas:
        origenes = ", ".join(f"{clave} {valor}" for clave, valor in sorted((r.get("origenes") or {}).items())) or "lote (sin campo origen)"
        concurrencia = f" ×{r['concurrencia']}" if r.get("concurrencia", 1) > 1 else ""
        lineas.append(
            f"| `POST {ruta_api}` | {escenario}{concurrencia} (`{nombre}`) | {origenes} | {r['exitosas']}/{r['peticiones']} | {r['errores']} | "
            f"{ms(r['mediana_ms'])} | {ms(r['p95_ms'])} | {ms(r['p99_ms'])} | {ms(r['maximo_ms'])} | "
            f"{'sí' if r['mediana_ms'] < UMBRAL_MS and not r['errores'] else 'no'} | {'sí' if r['p99_ms'] < UMBRAL_MS else 'no'} |"
        )
    lineas += [
        "",
        "Detalle de cada corrida: `latencia_predict.txt`, `latencia_predict_persona.txt` y `latencia/<nombre>.json` "
        "(el CSV por petición `latencia/<nombre>.csv` queda fuera de git).",
        "",
        "## Cómo se separan los escenarios",
        "",
        "- **Cálculo (1.ª llamada):** `cmd/latencia -variar` cambia un campo en cada petición (`fecha_primera_dosis` "
        "+1 día en `/predict/persona`; la edad +0,001 en el vector de `/predict`). Cada persona es nueva para el "
        f"modelo recién entrenado ({entrenamiento}), así que no hay caché: la API codifica, calcula y encola la persistencia. "
        "«Primera llamada» significa *primera vez que se pide esa persona*, no el arranque en frío del proceso "
        "(las 3 de calentamiento no se registran).",
        "- **Caché:** se repiten exactamente los mismos cuerpos; Redis responde (`origen = cache`).",
        "- **Caché vaciada:** `redis-cli FLUSHDB` y se repiten; la API no encuentra la clave en Redis y la lee de "
        "MongoDB (`origen = mongo`), que además vuelve a llenar Redis. No vuelve a calcular porque la predicción ya está persistida.",
        "- **Lote:** 30 filas en una sola petición a `/predict`; los lotes nunca consultan la caché.",
        "- El origen de cada respuesta se comprueba con el campo `origen` (columna «Origen observado»).",
        "",
        "## Hallazgo: `localhost` (IPv6) y cuerpos grandes",
        "",
        "En Windows `localhost` resuelve primero a `::1`. Por IPv6, el reenvío de puertos de Docker Desktop añade "
        "~48 ms a cada petición con un cuerpo grande (el lote de 30 filas, ~20 KB) cuando la conexión se reutiliza "
        "(keep-alive); por IPv4 (`127.0.0.1`) o con una conexión nueva no ocurre. Se comprobó a mano con curl 8.12.1 el 2026-12-04: tres "
        "POST del lote en la misma conexión tardaron 3,4 / 1,7 / 2,3 ms por `-4` y 5,0 / 48,8 / 49,9 ms por `-6`. "
        "El tiempo del servidor (`latencia_ms` de la respuesta) es < 1 ms en ambos casos, así que no es un defecto "
        "de la API ni de nginx sino del reenvío IPv6 del entorno de desarrollo; por eso el lote se mide por las dos vías "
        "(`predict_lote30` y `predict_lote30_ipv4`). Las peticiones de una persona (cuerpo < 1 KB) no se ven afectadas.",
        "",
        "## Resolución del reloj",
        "",
        f"`cmd/latencia` mide con el reloj monotónico de Go. En esta máquina su paso típico fue de "
        f"{', '.join(sorted({ms(r.get('resolucion_reloj_ms', 0)).replace(',00', '') for *_, r in filas}))} ms "
        "(campo `resolucion_reloj_ms` de cada JSON): en Windows el reloj avanza a saltos de ~0,5 ms. Por eso las "
        "latencias de 1-2 ms están cuantizadas a ese paso (un mínimo de 0,00 ms significa que la petición empezó y "
        "terminó dentro del mismo salto). Comparar escenarios con diferencias menores a ~0,5 ms no es concluyente; la "
        "conclusión respecto de 100 ms no cambia porque el error es dos órdenes de magnitud menor.",
        "",
        "## Máquina",
        "",
        "| Componente | Valor |",
        "|---|---|",
        f"| CPU | {hardware.get('cpu', 'no disponible')} ({hardware.get('nucleos', '?')} núcleos, {hardware.get('hilos', '?')} hilos) |",
        f"| RAM | {str(hardware.get('ram_gb', '?')).replace('.', ',')} GB |",
        f"| SO | {hardware.get('so', hardware.get('so_python'))} (versión {hardware.get('version', '?')}) |",
        f"| Docker | {docker.get('sistema', '?')} {docker.get('version', '?')}, motor en WSL2 (kernel {docker.get('kernel', '?')}), "
        f"{docker.get('cpus', '?')} CPU y {str(docker.get('memoria_gb', '?')).replace('.', ',')} GB visibles para los contenedores |",
        "| Stack | `docker compose --profile api --profile spa up -d --build` (spa nginx, api, nodo1, nodo2, mongo:7, redis:7-alpine) |",
        "",
        "## Comparación con el límite de 100 ms",
        "",
        "El requisito es una mediana menor que 100 ms (`cmd/latencia`, `umbral_ms`). La tabla indica para cada corrida si "
        "se cumple con la mediana y, de forma más exigente, con el p99. Las cifras son de una sola máquina de desarrollo con "
        "todo el stack en Docker Desktop; en otra máquina cambian, por eso el comando para repetirlas está arriba.",
        "",
    ]
    ruta.write_text("\n".join(lineas), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    sys.exit(main())
