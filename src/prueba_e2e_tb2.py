"""Prueba de extremo a extremo del despliegue TB2 con Docker Compose (issue #54).

Recorre el sistema completo a través de nginx (la SPA), como lo haría el
navegador: salud, login de admin y analista, control de roles, entrenamiento
distribuido, predicción legible con caché, estado del clúster y tolerancia a la
caída de un nodo (``docker compose stop nodo2``).

Solo usa la biblioteca estándar. Requiere el stack levantado:

    docker compose --profile api --profile spa up -d --build
    python src/prueba_e2e_tb2.py

Imprime PASA/FALLA por paso y guarda el resumen en
``reports/tb2/e2e_resultado.json``. Termina con código 1 si algún paso falla.
"""

import argparse
import json
import os
import platform
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

# Persona del ejemplo de docs/contrato_api_tb2.md §3.
PERSONA_CONTRATO = {
    "edad": 34,
    "sexo": "FEMENINO",
    "departamento": "LORETO",
    "provincia": "DATEM DEL MARANON",
    "distrito": "CAHUAPANAS",
    "fabricante": "SINOPHARM",
    "fecha_primera_dosis": "2021-09-14",
}

CORREO_ADMIN = "franz.toledo@correo.pe"
CORREO_ANALISTA = "analista@correo.pe"


class FalloPaso(Exception):
    """Error de verificación de un paso de la prueba."""


def leer_env(ruta):
    """Lee un archivo .env sencillo (CLAVE=valor) y devuelve un diccionario."""
    valores = {}
    if not os.path.exists(ruta):
        return valores
    with open(ruta, encoding="utf-8") as archivo:
        for linea in archivo:
            linea = linea.strip()
            if not linea or linea.startswith("#") or "=" not in linea:
                continue
            clave, valor = linea.split("=", 1)
            valores[clave.strip()] = valor.strip()
    return valores


class ClienteAPI:
    """Cliente HTTP mínimo con JSON y token Bearer."""

    def __init__(self, base, tiempo_espera=30.0):
        self.base = base.rstrip("/")
        self.tiempo_espera = tiempo_espera

    def pedir(self, metodo, ruta, token=None, cuerpo=None):
        """Devuelve (código HTTP, JSON o None). No lanza por códigos 4xx/5xx."""
        datos = json.dumps(cuerpo).encode("utf-8") if cuerpo is not None else None
        peticion = urllib.request.Request(self.base + ruta, data=datos, method=metodo)
        peticion.add_header("Accept", "application/json")
        if datos is not None:
            peticion.add_header("Content-Type", "application/json")
        if token:
            peticion.add_header("Authorization", "Bearer " + token)
        try:
            with urllib.request.urlopen(peticion, timeout=self.tiempo_espera) as respuesta:
                return respuesta.status, decodificar(respuesta.read())
        except urllib.error.HTTPError as error:
            return error.code, decodificar(error.read())

    def esperar(self, metodo, ruta, codigo, token=None):
        """Comprueba el código y devuelve el JSON; si no coincide, falla el paso."""
        obtenido, cuerpo = self.pedir(metodo, ruta, token)
        if obtenido != codigo:
            raise FalloPaso(f"{metodo} {ruta}: se esperaba {codigo} y llegó {obtenido} ({cuerpo})")
        return cuerpo


def decodificar(bytes_respuesta):
    """Convierte el cuerpo a JSON; si no es JSON devuelve None."""
    try:
        return json.loads(bytes_respuesta.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return None


def docker_compose(*argumentos):
    """Ejecuta docker compose desde la raíz del repositorio y devuelve la salida."""
    comando = ["docker", "compose", *argumentos]
    proceso = subprocess.run(comando, capture_output=True, text=True, check=False)
    if proceso.returncode != 0:
        raise FalloPaso(f"{' '.join(comando)} terminó con {proceso.returncode}: {proceso.stderr.strip()}")
    return proceso.stdout


def estados_nodos(cliente, token):
    """Devuelve {id_nodo: estado} según GET /metrics."""
    metricas = cliente.esperar("GET", "/metrics", 200, token)
    detalle = (metricas or {}).get("cluster", {}).get("nodos_detalle") or []
    return {nodo.get("id") or nodo.get("direccion"): nodo.get("estado") for nodo in detalle}


def esperar_condicion(descripcion, comprobar, limite_s, intervalo_s=2.0):
    """Repite comprobar() hasta que devuelva algo verdadero o se agote el tiempo."""
    fin = time.monotonic() + limite_s
    ultimo = None
    while time.monotonic() < fin:
        try:
            ultimo = comprobar()
        except FalloPaso as error:
            ultimo = str(error)
        else:
            if ultimo:
                return ultimo
        time.sleep(intervalo_s)
    raise FalloPaso(f"tiempo agotado ({limite_s:.0f} s) esperando {descripcion}; último valor: {ultimo}")


class PruebaE2E:
    """Ejecuta los pasos en orden y acumula los resultados."""

    def __init__(self, argumentos):
        self.argumentos = argumentos
        self.cliente = ClienteAPI(argumentos.base)
        self.resultados = []
        self.token_admin = None
        self.token_analista = None
        self.ejecucion_id = None

    def paso(self, nombre, funcion):
        """Ejecuta un paso, mide su duración e imprime PASA/FALLA."""
        inicio = time.perf_counter()
        try:
            detalle = funcion() or ""
            estado = "PASA"
        except (FalloPaso, urllib.error.URLError, OSError) as error:
            detalle = str(error)
            estado = "FALLA"
        segundos = time.perf_counter() - inicio
        self.resultados.append({"paso": nombre, "estado": estado, "segundos": round(segundos, 3), "detalle": detalle})
        print(f"[{estado}] {nombre} ({segundos:.2f} s) {detalle}", flush=True)
        return estado == "PASA"

    # ---- Pasos -----------------------------------------------------------

    def salud(self):
        def comprobar():
            codigo, cuerpo = self.cliente.pedir("GET", "/health")
            return cuerpo if codigo == 200 and cuerpo and cuerpo.get("estado") == "ok" else None

        try:
            cuerpo = esperar_condicion("GET /health", comprobar, self.argumentos.espera_salud)
        except urllib.error.URLError as error:
            raise FalloPaso(f"la API no responde en {self.cliente.base}: {error}") from error
        return f"nodos configurados {cuerpo.get('nodos_configurados')}, modelo cargado {cuerpo.get('modelo_cargado')}"

    def login(self, correo, rol):
        codigo, respuesta = self.cliente.pedir(
            "POST", "/auth/login", cuerpo={"correo": correo, "contrasena": self.argumentos.contrasena, "rol": rol}
        )
        if codigo != 200 or not respuesta or not respuesta.get("token"):
            raise FalloPaso(f"login de {correo} como {rol}: código {codigo} ({respuesta})")
        if respuesta["usuario"]["rol"] != rol:
            raise FalloPaso(f"el token de {correo} tiene rol {respuesta['usuario']['rol']}, se esperaba {rol}")
        return respuesta["token"]

    def login_admin(self):
        self.token_admin = self.login(CORREO_ADMIN, "admin")
        return f"{CORREO_ADMIN} (admin)"

    def login_analista(self):
        self.token_analista = self.login(CORREO_ANALISTA, "analista")
        return f"{CORREO_ANALISTA} (analista)"

    def roles_analista(self):
        self.cliente.esperar("GET", "/metrics", 403, self.token_analista)
        codigo, _ = self.cliente.pedir("POST", "/train", self.token_analista, {"epocas": 1})
        if codigo != 403:
            raise FalloPaso(f"POST /train como analista: se esperaba 403 y llegó {codigo}")
        self.cliente.esperar("GET", "/metrics", 401)
        return "analista: 403 en /metrics y /train; sin token: 401"

    def entrenar(self):
        def lanzar():
            codigo, cuerpo = self.cliente.pedir(
                "POST", "/train", self.token_admin, {"epocas": self.argumentos.epocas, "lote": 1024}
            )
            if codigo == 409:  # otro entrenamiento en curso: se espera a que termine
                return None
            if codigo != 202:
                raise FalloPaso(f"POST /train: se esperaba 202 y llegó {codigo} ({cuerpo})")
            return cuerpo

        aceptada = esperar_condicion("que no haya otro entrenamiento en curso", lanzar, 120)
        self.ejecucion_id = aceptada["id"]

        def terminada():
            lista = self.cliente.esperar("GET", "/ejecuciones?limite=20", 200, self.token_admin)
            for ejecucion in lista.get("items") or []:
                if ejecucion.get("id") == self.ejecucion_id and ejecucion.get("estado") != "en_curso":
                    return ejecucion
            return None

        ejecucion = esperar_condicion("el fin del entrenamiento en /ejecuciones", terminada, self.argumentos.espera_entrenamiento)
        if ejecucion["estado"] != "terminada":
            raise FalloPaso(f"la ejecución {self.ejecucion_id} terminó en estado {ejecucion['estado']}: {ejecucion.get('error')}")
        return (
            f"ejecución {self.ejecucion_id}: {ejecucion.get('nodos')} nodos, "
            f"{ejecucion.get('filas_totales')} filas, {ejecucion.get('segundos', 0):.2f} s"
        )

    def metricas_por_epoca(self):
        if not self.ejecucion_id:
            raise FalloPaso("no hay ejecución (falló el paso de entrenamiento)")
        cuerpo = self.cliente.esperar("GET", f"/ejecuciones/{self.ejecucion_id}/metricas", 200, self.token_admin)
        metricas = cuerpo.get("metricas") or []
        if not metricas:
            raise FalloPaso("la ejecución no tiene métricas por época")
        epocas = sorted(metrica["epoca"] for metrica in metricas)
        if epocas[0] < 1 or any(metrica.get("perdida") is None for metrica in metricas):
            raise FalloPaso(f"métricas incompletas: {metricas[:2]}")
        return f"{len(metricas)} épocas, pérdida final {metricas[-1]['perdida']:.4f}"

    def predecir_persona(self, origen_esperado):
        codigo, respuesta = self.cliente.pedir("POST", "/predict/persona", self.token_analista, PERSONA_CONTRATO)
        if codigo != 200:
            raise FalloPaso(f"POST /predict/persona: código {codigo} ({respuesta})")
        probabilidad = respuesta.get("probabilidad")
        if probabilidad is None or not 0.0 <= probabilidad <= 1.0 or len(respuesta.get("factores") or []) == 0:
            raise FalloPaso(f"respuesta incompleta: {respuesta}")
        if origen_esperado and respuesta.get("origen") not in origen_esperado:
            raise FalloPaso(f"origen {respuesta.get('origen')}, se esperaba {' o '.join(origen_esperado)}")
        return f"probabilidad {probabilidad:.4f}, clase {respuesta.get('clase')}, origen {respuesta.get('origen')}"

    def nodos_sanos(self):
        def dos_sanos():
            estados = estados_nodos(self.cliente, self.token_admin)
            sanos = [nodo for nodo, estado in estados.items() if estado == "healthy"]
            return estados if len(sanos) >= 2 else None

        estados = esperar_condicion("2 nodos healthy en /metrics", dos_sanos, 60)
        return f"nodos: {estados}"

    def caida_nodo(self):
        docker_compose("stop", "nodo2")

        def nodo2_caido():
            estados = estados_nodos(self.cliente, self.token_admin)
            return estados if estados.get("nodo-2") == "caido" else None

        estados = esperar_condicion("nodo-2 en estado caido", nodo2_caido, 60)
        # El modelo vive en la API: la predicción no depende de los nodos.
        prediccion = self.predecir_persona(None)
        return f"nodos: {estados}; /predict/persona sigue respondiendo ({prediccion})"

    def recuperar_nodo(self):
        docker_compose("start", "nodo2")
        return self.nodos_sanos()

    # ---- Ejecución completa ------------------------------------------------

    def ejecutar(self):
        if not self.paso("1. GET /health responde", self.salud):
            return  # sin API no tiene sentido seguir
        self.paso("2. Login como admin", self.login_admin)
        self.paso("3. Login como analista", self.login_analista)
        if not (self.token_admin and self.token_analista):
            return
        self.paso("4. Analista recibe 403 en /metrics y /train", self.roles_analista)
        self.paso("5. POST /train y fin en /ejecuciones", self.entrenar)
        self.paso("6. Métricas por época de la ejecución", self.metricas_por_epoca)
        self.paso("7. POST /predict/persona (cálculo)", lambda: self.predecir_persona(("calculo",)))
        self.paso("8. POST /predict/persona (caché)", lambda: self.predecir_persona(("cache", "mongo")))
        self.paso("9. /metrics con 2 nodos healthy", self.nodos_sanos)
        if self.argumentos.sin_caida:
            return
        self.paso("10. Parar nodo2: pasa a caido y la predicción sigue", self.caida_nodo)
        self.paso("11. Levantar nodo2: vuelve a healthy", self.recuperar_nodo)


def leer_argumentos():
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    entorno = leer_env(os.path.join(raiz, ".env"))
    analizador = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    analizador.add_argument("--base", default="http://localhost:3000/api", help="URL de la API a través de nginx")
    analizador.add_argument(
        "--contrasena",
        default=os.environ.get("SEED_CONTRASENA") or entorno.get("SEED_CONTRASENA") or "vacunarisk2026",
        help="contraseña de los usuarios de prueba (por defecto SEED_CONTRASENA de .env)",
    )
    analizador.add_argument("--epocas", type=int, default=3, help="épocas del entrenamiento de prueba")
    analizador.add_argument("--espera-salud", type=float, default=120, help="segundos máximos esperando /health")
    analizador.add_argument("--espera-entrenamiento", type=float, default=300, help="segundos máximos esperando el fin del entrenamiento")
    analizador.add_argument("--sin-caida", action="store_true", help="omite la prueba de caída de nodo2")
    analizador.add_argument("--salida", default="reports/tb2/e2e_resultado.json", help="JSON con el resultado")
    return analizador.parse_args(), raiz


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # consola de Windows (cp1252)
    argumentos, raiz = leer_argumentos()
    os.chdir(raiz)  # docker compose y la salida usan rutas relativas a la raíz
    print(f"Prueba de extremo a extremo contra {argumentos.base}", flush=True)
    inicio = time.perf_counter()
    prueba = PruebaE2E(argumentos)
    prueba.ejecutar()
    total = time.perf_counter() - inicio

    fallidos = [resultado for resultado in prueba.resultados if resultado["estado"] != "PASA"]
    resumen = {
        "fecha": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "base": argumentos.base,
        "plataforma": platform.platform(),
        "epocas": argumentos.epocas,
        "segundos_totales": round(total, 3),
        "pasos": len(prueba.resultados),
        "pasan": len(prueba.resultados) - len(fallidos),
        "fallan": len(fallidos),
        "resultado": "PASA" if not fallidos and prueba.resultados else "FALLA",
        "detalle": prueba.resultados,
    }
    os.makedirs(os.path.dirname(argumentos.salida) or ".", exist_ok=True)
    with open(argumentos.salida, "w", encoding="utf-8") as archivo:
        json.dump(resumen, archivo, ensure_ascii=False, indent=2)
        archivo.write("\n")
    print(f"\n{resumen['pasan']}/{resumen['pasos']} pasos pasan en {total:.1f} s → {resumen['resultado']}")
    print(f"Resultado guardado en {argumentos.salida}")
    sys.exit(0 if resumen["resultado"] == "PASA" else 1)


if __name__ == "__main__":
    main()
