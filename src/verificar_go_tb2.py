"""Evidencia de calidad del código Go para el TB2 (issue #55), en Linux.

Ejecuta dentro de un contenedor ``golang:1.22`` (Linux, con gcc, como CI), con
el repositorio montado en ``/app``:

1. ``go vet ./...`` y ``gofmt -l ./cmd ./internal`` → ``reports/tb2/vet_gofmt.txt``.
   Para cada archivo que ``gofmt -l`` lista se comprueba si el único problema son
   los finales de línea CRLF (checkout de Windows con ``core.autocrlf=true``):
   se quita ``\\r`` y se vuelve a pasar por ``gofmt -l``.
2. ``go test -race -count=1 ./...`` → ``reports/tb2/race_test.txt`` (salida
   completa, fecha, imagen y versión de Go).

En Windows ``-race`` necesita gcc, por eso se usa Docker. Solo biblioteca
estándar. Ejecutar desde la raíz del repo:

    python src/verificar_go_tb2.py            # o: mise run tb2:race
    python src/verificar_go_tb2.py --sin-race # solo vet y gofmt

Devuelve 1 si vet, el formato (sin contar CRLF) o las pruebas fallan.
"""

import argparse
import os
import platform
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

IMAGEN = "golang:1.22"

# Comprueba gofmt y separa los avisos que solo se deben a CRLF.
SCRIPT_GOFMT = r"""
listados=$(gofmt -l ./cmd ./internal)
total=0; crlf=0; formato=0
for archivo in $listados; do
  total=$((total+1))
  if [ -n "$(tr -d '\r' < "$archivo" | gofmt -l)" ]; then
    formato=$((formato+1)); echo "FORMATO $archivo"
  else
    crlf=$((crlf+1)); echo "solo CRLF $archivo"
  fi
done
echo "archivos listados por gofmt -l: $total"
echo "solo por finales de línea CRLF: $crlf"
echo "con problemas reales de formato: $formato"
[ "$formato" -eq 0 ]
"""


def comando_docker(raiz, script):
    """Arma el docker run con el repo montado y cachés de módulos y compilación."""
    return [
        "docker", "run", "--rm",
        "-e", "GOFLAGS=-buildvcs=false",
        "-v", f"{raiz}:/app",
        "-v", "vacunas-go-mod:/go/pkg/mod",
        "-v", "vacunas-go-build:/root/.cache/go-build",
        "-w", "/app", IMAGEN, "sh", "-c", script,
    ]


def ejecutar(raiz, script):
    """Ejecuta el script en el contenedor y devuelve (código, salida combinada)."""
    proceso = subprocess.run(
        comando_docker(raiz, script), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, encoding="utf-8", errors="replace",
    )
    return proceso.returncode, proceso.stdout


def encabezado(titulo, version_go):
    """Encabezado común con fecha, imagen y anfitrión."""
    ahora = datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")
    return (
        f"# {titulo}\n"
        f"fecha: {ahora}\n"
        f"imagen: {IMAGEN} ({version_go})\n"
        f"anfitrión: {platform.system()} {platform.release()} (Docker Desktop, contenedor Linux)\n"
        f"comando: docker run --rm -e GOFLAGS=-buildvcs=false -v <repo>:/app -w /app {IMAGEN} ...\n\n"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--carpeta", default="reports/tb2", help="carpeta de salida")
    parser.add_argument("--sin-race", action="store_true", help="solo go vet y gofmt")
    args = parser.parse_args()

    raiz = os.getcwd()
    carpeta = Path(args.carpeta)
    carpeta.mkdir(parents=True, exist_ok=True)
    _, version_go = ejecutar(raiz, "go version")
    version_go = version_go.strip()
    print(version_go, flush=True)

    codigo_vet, salida_vet = ejecutar(raiz, "go vet ./... && echo 'go vet ./...: sin avisos'")
    codigo_fmt, salida_fmt = ejecutar(raiz, SCRIPT_GOFMT)
    texto = (
        encabezado("go vet y gofmt (TB2 #55)", version_go)
        + "$ go vet ./...\n" + salida_vet + f"código de salida: {codigo_vet}\n\n"
        + "$ gofmt -l ./cmd ./internal  (y, por archivo, tr -d '\\r' | gofmt -l)\n"
        + salida_fmt + f"código de salida: {codigo_fmt}\n"
    )
    (carpeta / "vet_gofmt.txt").write_text(texto, encoding="utf-8", newline="\n")
    print(texto)
    fallo = codigo_vet != 0 or codigo_fmt != 0

    if not args.sin_race:
        print("$ go test -race -count=1 ./...  (puede tardar varios minutos)", flush=True)
        inicio = datetime.now()
        codigo_race, salida_race = ejecutar(raiz, "go test -race -count=1 ./...")
        segundos = (datetime.now() - inicio).total_seconds()
        texto = (
            encabezado("go test -race -count=1 ./... (TB2 #55)", version_go)
            + "$ go test -race -count=1 ./...\n" + salida_race
            + f"\ncódigo de salida: {codigo_race}\nduración total: {segundos:.0f} s\n"
        )
        (carpeta / "race_test.txt").write_text(texto, encoding="utf-8", newline="\n")
        print(texto)
        fallo = fallo or codigo_race != 0

    return 1 if fallo else 0


if __name__ == "__main__":
    sys.exit(main())
