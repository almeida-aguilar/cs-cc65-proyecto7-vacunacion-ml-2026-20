"""Recorre la SPA con un navegador automatizado y guarda las capturas del TB2 (issue #55).

Usa Playwright (``pip install playwright``) con el Chrome instalado en el
sistema (``--canal chrome``; con ``--canal chromium`` usa el de
``playwright install chromium``), sin cabeza, contra el stack de Compose ya
levantado (``http://localhost:3000``). Entra por la pantalla de login como lo
haría una persona, así que ninguna captura muestra un token: el JWT queda en el
``sessionStorage`` del navegador y no se escribe en ningún archivo.

Capturas en ``docs/capturas/tb2/``:

    01_login.png                 formulario de login (correo de analista, contraseña oculta)
    02_panel_impacto.png         panel de impacto como analista
    03_simulador_resultado.png   simulador con la persona del contrato (Loreto)
    04_prioridades_loreto.png    prioridades filtradas por Loreto
    10_analista_sin_admin.png    analista que abre /entrenamiento (sin permisos)
    05_entrenamiento.png         admin: entrenamiento distribuido terminado
    06_entrenamiento_409.png     admin: segundo entrenamiento mientras otro corre (409)
    07_cluster_sano.png          clúster con los 2 nodos sanos
    08_cluster_caido.png         clúster con nodo2 detenido (docker compose stop nodo2)
    09_swagger.png               Swagger UI en /api/docs (sin autorizar)

Desde la raíz del repo:

    python src/capturas_tb2.py

Imprime PASA/FALLA por captura y guarda el resumen en
``reports/tb2/capturas_resultado.json``.
"""

import argparse
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prueba_e2e_tb2 import CORREO_ADMIN, CORREO_ANALISTA, PERSONA_CONTRATO, leer_env  # noqa: E402

try:
    from playwright.sync_api import TimeoutError as TiempoAgotado
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover - depende del entorno
    print("Falta Playwright: pip install playwright (y usa --canal chrome o playwright install chromium)")
    sys.exit(2)


class Recorrido:
    """Navega la SPA y guarda cada captura, registrando PASA/FALLA."""

    def __init__(self, pagina, argumentos, carpeta):
        self.pagina = pagina
        self.argumentos = argumentos
        self.carpeta = carpeta
        self.resultados = []

    def captura(self, archivo, descripcion, funcion):
        inicio = time.perf_counter()
        try:
            detalle = funcion() or ""
            self.pagina.screenshot(path=str(self.carpeta / archivo), full_page=True)
            estado = "PASA"
        except (TiempoAgotado, AssertionError, RuntimeError) as error:
            detalle = str(error).splitlines()[0]
            estado = "FALLA"
            self.pagina.screenshot(path=str(self.carpeta / f"fallo_{archivo}"), full_page=True)
        segundos = time.perf_counter() - inicio
        self.resultados.append({"captura": archivo, "descripcion": descripcion, "estado": estado,
                                "segundos": round(segundos, 2), "detalle": detalle})
        print(f"[{estado}] {archivo}: {descripcion} {detalle}", flush=True)

    # ---- utilidades ---------------------------------------------------------

    def ir(self, ruta):
        self.pagina.goto(self.argumentos.url + ruta)
        self.pagina.wait_for_load_state("networkidle")

    def llenar_login(self, correo, rol):
        self.ir("/login")
        self.pagina.get_by_label("Correo").fill(correo)
        self.pagina.get_by_label("Contraseña").fill(self.argumentos.contrasena)
        self.pagina.get_by_text("Administrador" if rol == "admin" else "Analista", exact=True).click()

    def entrar(self, correo, rol):
        self.pagina.context.clear_cookies()
        self.pagina.goto(self.argumentos.url + "/login")
        self.pagina.evaluate("() => { sessionStorage.clear(); localStorage.clear(); }")
        self.llenar_login(correo, rol)
        self.pagina.get_by_role("button", name="Ingresar").click()
        self.pagina.wait_for_url(lambda url: "/login" not in url, timeout=15000)
        self.pagina.wait_for_load_state("networkidle")

    def texto_visible(self, texto, tiempo=15000):
        self.pagina.get_by_text(texto).first.wait_for(state="visible", timeout=tiempo)

    # ---- pantallas ----------------------------------------------------------

    def login(self):
        self.llenar_login(CORREO_ANALISTA, "analista")
        return "correo de analista y contraseña enmascarada; sin enviar"

    def panel(self):
        self.entrar(CORREO_ANALISTA, "analista")
        self.texto_visible("Panel de impacto")
        self.pagina.wait_for_timeout(1500)  # gráficos
        return "analista en /"

    def simulador(self):
        self.ir("/simulador")
        p = PERSONA_CONTRATO
        self.pagina.get_by_label("Edad (años)").fill(str(p["edad"]))
        self.pagina.get_by_label("Sexo").select_option(p["sexo"])
        self.pagina.get_by_label("Departamento").select_option(p["departamento"])
        self.pagina.get_by_label("Provincia").select_option(p["provincia"])
        self.pagina.get_by_label("Distrito").select_option(p["distrito"])
        self.pagina.get_by_label("Fabricante 1.ª dosis").select_option(p["fabricante"])
        self.pagina.get_by_label("Fecha 1.ª dosis").fill(p["fecha_primera_dosis"])
        self.pagina.get_by_role("button", name="Calcular riesgo").click()
        self.texto_visible("Origen")
        self.pagina.wait_for_timeout(800)
        return "persona del contrato: 34 años, Loreto / Datem del Marañón / Cahuapanas, Sinopharm"

    def prioridades(self):
        self.ir("/prioridades")
        self.pagina.get_by_label("Departamento").select_option(label="Loreto")
        self.pagina.wait_for_load_state("networkidle")
        self.pagina.wait_for_timeout(800)
        return "filtro Departamento = Loreto"

    def sin_permisos(self):
        self.ir("/entrenamiento")
        if self.pagina.get_by_role("button", name="Iniciar entrenamiento distribuido").count():
            raise AssertionError("el analista ve el formulario de entrenamiento")
        return f"URL final {self.pagina.url.removeprefix(self.argumentos.url)}"

    def entrenamiento(self):
        self.entrar(CORREO_ADMIN, "admin")
        self.ir("/entrenamiento")
        self.pagina.get_by_role("button", name="Iniciar entrenamiento distribuido").click()
        self.texto_visible("Sensibilidad", tiempo=120000)
        self.pagina.wait_for_load_state("networkidle")
        self.pagina.wait_for_timeout(1500)
        return "entrenamiento con los parámetros por defecto, terminado"

    def entrenamiento_409(self):
        token = login_api(self.argumentos.url + "/api", CORREO_ADMIN, self.argumentos.contrasena, "admin")
        codigo = pedir_api(self.argumentos.url + "/api/train", token, {"epocas": 300, "lote": 128})
        if codigo != 202:
            raise RuntimeError(f"no se pudo lanzar el entrenamiento largo: {codigo}")
        self.ir("/entrenamiento")
        self.pagina.get_by_role("button", name="Iniciar entrenamiento distribuido").click()
        self.texto_visible("409")
        self.pagina.wait_for_timeout(800)
        return "entrenamiento largo lanzado por API (300 épocas) y un segundo desde la SPA"

    def cluster_sano(self):
        esperar_sin_entrenamiento(self.argumentos.url + "/api", self.argumentos.contrasena)
        self.ir("/cluster")
        self.pagina.wait_for_timeout(6000)  # un ciclo de sondeo (5 s) y eventos de WebSocket
        return "2 nodos sanos"

    def cluster_caido(self):
        subprocess.run(["docker", "compose", "stop", "nodo2"], check=True, capture_output=True)
        try:
            self.ir("/cluster")
            fin = time.monotonic() + 45
            while time.monotonic() < fin:
                if self.pagina.get_by_text("caido", exact=False).count() or self.pagina.get_by_text("caído", exact=False).count():
                    break
                self.pagina.wait_for_timeout(1000)
            else:
                raise AssertionError("la pantalla no mostró el nodo caído en 45 s")
            self.pagina.wait_for_timeout(1000)
            self.pagina.screenshot(path=str(self.carpeta / "08_cluster_caido.png"), full_page=True)
        finally:
            subprocess.run(["docker", "compose", "start", "nodo2"], check=True, capture_output=True)
        return "nodo2 detenido con docker compose stop y vuelto a levantar después"

    def swagger(self):
        self.pagina.goto(self.argumentos.url + "/api/docs")
        self.pagina.locator(".swagger-ui .info").first.wait_for(state="visible", timeout=30000)
        self.pagina.wait_for_timeout(1000)
        return "Swagger UI sin autorizar (no muestra ningún token)"


def login_api(base, correo, contrasena, rol):
    """Token de la API (solo en memoria) para lanzar el entrenamiento largo."""
    datos = json.dumps({"correo": correo, "contrasena": contrasena, "rol": rol}).encode()
    peticion = urllib.request.Request(base + "/auth/login", data=datos, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(peticion, timeout=30) as respuesta:
        return json.loads(respuesta.read())["token"]


def pedir_api(url, token, cuerpo=None):
    """POST/GET con token; devuelve el código HTTP."""
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
    peticion = urllib.request.Request(url, data=datos, headers={"Content-Type": "application/json",
                                                                "Authorization": "Bearer " + token})
    try:
        with urllib.request.urlopen(peticion, timeout=30) as respuesta:
            return respuesta.status
    except urllib.error.HTTPError as error:
        return error.code


def esperar_sin_entrenamiento(base, contrasena, limite_s=300):
    """Espera a que /health diga entrenando=false."""
    fin = time.monotonic() + limite_s
    while time.monotonic() < fin:
        with urllib.request.urlopen(base + "/health", timeout=10) as respuesta:
            if not json.loads(respuesta.read()).get("entrenando"):
                return
        time.sleep(2)
    raise RuntimeError("el entrenamiento largo no terminó a tiempo")


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    raiz = Path(__file__).resolve().parent.parent
    os.chdir(raiz)
    entorno = leer_env(".env")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--url", default="http://localhost:3000", help="URL pública de la SPA")
    parser.add_argument("--contrasena", default=os.environ.get("SEED_CONTRASENA") or entorno.get("SEED_CONTRASENA") or "vacunarisk2026")
    parser.add_argument("--canal", default="chrome", help="chrome, msedge o chromium (navegador de Playwright)")
    parser.add_argument("--carpeta", default="docs/capturas/tb2", help="carpeta de las capturas")
    parser.add_argument("--salida", default="reports/tb2/capturas_resultado.json", help="resumen JSON")
    args = parser.parse_args()

    carpeta = Path(args.carpeta)
    carpeta.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        lanzador = playwright.chromium
        navegador = lanzador.launch(headless=True, channel=None if args.canal == "chromium" else args.canal)
        contexto = navegador.new_context(viewport={"width": 1440, "height": 900}, locale="es-PE")
        pagina = contexto.new_page()
        pagina.set_default_timeout(20000)
        recorrido = Recorrido(pagina, args, carpeta)
        recorrido.captura("01_login.png", "Pantalla de login", recorrido.login)
        recorrido.captura("02_panel_impacto.png", "Panel de impacto (analista)", recorrido.panel)
        recorrido.captura("03_simulador_resultado.png", "Simulador con resultado", recorrido.simulador)
        recorrido.captura("04_prioridades_loreto.png", "Prioridades filtradas por Loreto", recorrido.prioridades)
        recorrido.captura("10_analista_sin_admin.png", "Analista en /entrenamiento", recorrido.sin_permisos)
        recorrido.captura("05_entrenamiento.png", "Entrenamiento distribuido (admin)", recorrido.entrenamiento)
        recorrido.captura("06_entrenamiento_409.png", "Segundo entrenamiento: 409", recorrido.entrenamiento_409)
        recorrido.captura("07_cluster_sano.png", "Clúster sano", recorrido.cluster_sano)
        # cluster_caido guarda su propia captura antes de volver a levantar nodo2.
        recorrido.captura("08_cluster_caido_restablecido.png", "Clúster con nodo2 caído", recorrido.cluster_caido)
        recorrido.captura("09_swagger.png", "Swagger UI", recorrido.swagger)
        navegador.close()

    sobrante = carpeta / "08_cluster_caido_restablecido.png"
    if sobrante.exists():
        sobrante.unlink()  # solo interesa la captura con el nodo caído
    for resultado in recorrido.resultados:
        if resultado["captura"] == "08_cluster_caido_restablecido.png":
            resultado["captura"] = "08_cluster_caido.png"
    fallidas = [r for r in recorrido.resultados if r["estado"] != "PASA"]
    resumen = {
        "fecha": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "url": args.url, "navegador": args.canal, "capturas": len(recorrido.resultados),
        "pasan": len(recorrido.resultados) - len(fallidas), "fallan": len(fallidas),
        "detalle": recorrido.resultados,
    }
    Path(args.salida).write_text(json.dumps(resumen, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"\n{resumen['pasan']}/{resumen['capturas']} capturas en {carpeta}; resumen en {args.salida}")
    return 0 if not fallidas else 1


if __name__ == "__main__":
    sys.exit(main())
