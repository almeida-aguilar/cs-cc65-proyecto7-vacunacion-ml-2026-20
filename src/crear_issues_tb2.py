"""Crea los issues del entregable 3 (TB2) y los agrega al tablero Kanban.

Lee los archivos de docs/tb2_issues/ en orden. En cada archivo:
  - línea 1: título del issue
  - línea 2: "etiquetas: a, b" (opcional; siempre se agrega la etiqueta tb2)
  - resto: cuerpo en Markdown

Las dependencias se escriben como {{NN}} (el prefijo del archivo) y se
reemplazan por el número real del issue (#N) a medida que se crean, por eso
los archivos deben estar ordenados de modo que cada dependencia exista antes.

Es idempotente: si ya existe un issue con el mismo título y la etiqueta tb2,
lo reutiliza en lugar de duplicarlo.

Uso:
    gh auth refresh -s project          # una sola vez, para el tablero
    python src/crear_issues_tb2.py --simular   # muestra lo que haría
    python src/crear_issues_tb2.py             # crea etiqueta, issues y tarjetas
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ETIQUETA = "tb2"
COLOR = "7057ff"
DESCRIPCION = "Entregable 3 (TB2): SPA, integración y evaluación"
CARPETA = Path("docs/tb2_issues")
DUENO_PROYECTO = "almeida-aguilar"
NUMERO_PROYECTO = "3"
MARCADOR = re.compile(r"\{\{(\d{2})\}\}")


def gh(*argumentos: str, capturar: bool = True) -> str:
    """Ejecuta la CLI de GitHub y devuelve su salida estándar."""
    resultado = subprocess.run(
        ["gh", *argumentos], capture_output=capturar, text=True, encoding="utf-8"
    )
    if resultado.returncode != 0:
        raise RuntimeError(f"gh {' '.join(argumentos)}\n{resultado.stderr}")
    return resultado.stdout.strip() if capturar else ""


def leer_issue(archivo: Path) -> tuple[str, str, list[str], str]:
    """Devuelve (clave, título, etiquetas, cuerpo) de un archivo de issue."""
    lineas = archivo.read_text(encoding="utf-8").splitlines()
    clave = archivo.name[:2]
    titulo = lineas[0].strip()
    etiquetas = [ETIQUETA]
    inicio = 1
    if len(lineas) > 1 and lineas[1].lower().startswith("etiquetas:"):
        extra = lineas[1].split(":", 1)[1]
        etiquetas += [e.strip() for e in extra.split(",") if e.strip()]
        inicio = 2
    cuerpo = "\n".join(lineas[inicio:]).strip() + "\n"
    return clave, titulo, etiquetas, cuerpo


def asegurar_etiqueta(simular: bool) -> None:
    """Crea la etiqueta tb2 si no existe."""
    existentes = json.loads(gh("label", "list", "--limit", "200", "--json", "name"))
    if any(e["name"] == ETIQUETA for e in existentes):
        print(f"Etiqueta '{ETIQUETA}' ya existe.")
        return
    print(f"Creando etiqueta '{ETIQUETA}'.")
    if not simular:
        gh("label", "create", ETIQUETA, "--color", COLOR, "--description", DESCRIPCION)


def issues_existentes() -> dict[str, dict]:
    """Issues ya creados con la etiqueta tb2, indexados por título."""
    salida = gh(
        "issue", "list", "--state", "all", "--label", ETIQUETA,
        "--limit", "100", "--json", "number,title,url",
    )
    return {issue["title"]: issue for issue in json.loads(salida)}


def agregar_al_tablero(url: str) -> None:
    """Agrega el issue al tablero Kanban; avisa si falta el permiso 'project'."""
    try:
        gh("project", "item-add", NUMERO_PROYECTO, "--owner", DUENO_PROYECTO, "--url", url)
    except RuntimeError as error:
        print(f"  ! No se pudo agregar al tablero ({error}).")
        print("    Ejecuta 'gh auth refresh -s project' y vuelve a correr el script.")


def main() -> None:
    # En la consola de Windows los emojis de los títulos fallan sin UTF-8.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--simular", action="store_true", help="no crea nada, solo muestra")
    parser.add_argument("--sin-tablero", action="store_true", help="no agrega al Project")
    args = parser.parse_args()

    archivos = sorted(CARPETA.glob("[0-9][0-9]-*.md"))
    if not archivos:
        sys.exit(f"No hay archivos en {CARPETA}. Ejecuta desde la raíz del repositorio.")

    asegurar_etiqueta(args.simular)
    existentes = issues_existentes()
    numeros: dict[str, str] = {}

    for archivo in archivos:
        clave, titulo, etiquetas, cuerpo = leer_issue(archivo)

        def reemplazar(coincidencia: re.Match) -> str:
            dependencia = coincidencia.group(1)
            if dependencia not in numeros:
                raise SystemExit(f"{archivo.name}: depende de {dependencia}, que aún no existe.")
            return numeros[dependencia]

        cuerpo = MARCADOR.sub(reemplazar, cuerpo)

        if titulo in existentes:
            issue = existentes[titulo]
            numeros[clave] = f"#{issue['number']}"
            print(f"= {numeros[clave]} ya existe: {titulo}")
            continue

        if args.simular:
            numeros[clave] = f"#<{clave}>"
            print(f"+ (simulado) {titulo}  [{', '.join(etiquetas)}]")
            continue

        comando = ["issue", "create", "--title", titulo, "--body", cuerpo]
        for etiqueta in etiquetas:
            comando += ["--label", etiqueta]
        url = gh(*comando).splitlines()[-1]
        numeros[clave] = "#" + url.rstrip("/").rsplit("/", 1)[-1]
        print(f"+ {numeros[clave]} {titulo}")
        if not args.sin_tablero:
            agregar_al_tablero(url)

    print("\nListo. Regenera el snapshot con:")
    print("  python src/generar_tareas.py --etiqueta tb2")


if __name__ == "__main__":
    main()
