"""Genera los datos pequeños de prueba del PC4 en data/prueba/.

Si existe data/modelo/train_raw.csv toma sus primeras N filas; si no, genera
datos sintéticos con las 50 variables de `internal/impacto/datos/codificacion.json`
(mismo orden, `deserto` 0/1 al final, ~8 % de positivos, semilla 42) y lo avisa.
Así el modelo entrenado con estos shards admite `POST /predict/persona`, que
necesita el vector completo de 50 variables. Las filas se reparten en
`nodo1.csv`, `nodo2.csv`, ... con la misma cabecera, para levantar los nodos ML
sin copiar el dataset completo. También escribe `predicciones.json` con 30
filas de ejemplo (sin la etiqueta) para medir la latencia de /predict.

Ejecutar siempre desde la raíz del repo. La carpeta data/ no se versiona.
"""
import argparse
import csv
import json
import math
import random
import sys
from pathlib import Path

SEMILLA = 42
FRACCION_POSITIVOS = 0.08
FILAS_PREDICCION = 30
RAIZ = Path(__file__).resolve().parent.parent
CODIFICACION = RAIZ / "internal" / "impacto" / "datos" / "codificacion.json"
ETIQUETA = "deserto"


def cargar_codificacion(ruta: Path = CODIFICACION):
    """Lee las tablas de codificación; la lista de columnas sale de aquí, no se copia."""
    with ruta.open(encoding="utf-8") as archivo:
        codificacion = json.load(archivo)
    columnas = codificacion["columnas"]
    if len(columnas) != codificacion["n_variables"]:
        raise ValueError(f"{ruta}: {len(columnas)} columnas pero n_variables = {codificacion['n_variables']}")
    return codificacion


def leer_reales(ruta: Path, filas: int):
    """Devuelve (cabecera, filas) con las primeras `filas` filas del CSV real."""
    with ruta.open(newline="", encoding="utf-8-sig") as archivo:
        lector = csv.reader(archivo)
        cabecera = next(lector)
        datos = []
        for fila in lector:
            if len(datos) >= filas:
                break
            datos.append(fila)
    return cabecera, datos


def acotar(valor: float, minimo: float = 0.0, maximo: float = 1.0) -> float:
    """Limita un valor al intervalo [minimo, maximo]."""
    return min(max(valor, minimo), maximo)


def generar_sinteticos(filas: int, codificacion):
    """Datos sintéticos con las 50 variables del modelo (etiqueta al final).

    Las variables de un mismo grupo son one-hot: exactamente una categoría
    activa por fila (grupo etario, fabricante y departamento). El fabricante
    OTRO no se activa porque en los datos limpios está vacío. Usa solo la
    biblioteca estándar para no exigir pandas/numpy.
    """
    azar = random.Random(SEMILLA)
    columnas = codificacion["columnas"]
    grupos_edad = codificacion["edad"]["grupos"]
    fabricantes = codificacion["fabricantes"]
    pesos_fabricante = fabricantes["observados_con_ventana"]
    nombres_fabricante = [nombre for nombre in pesos_fabricante if nombre in fabricantes["columnas"]]
    pesos = [pesos_fabricante[nombre] for nombre in nombres_fabricante]
    departamentos = codificacion["departamentos"]
    nombres_departamento = sorted(departamentos)
    prior = codificacion["defecto"]["prior_te"]

    registros = []
    for _ in range(filas):
        edad = int(acotar(round(azar.gauss(40, 22)), 0, 100))
        grupo = next(g for g in grupos_edad if g["desde"] <= edad < g["hasta_excluido"])
        fabricante = azar.choices(nombres_fabricante, weights=pesos)[0]
        departamento = departamentos[azar.choice(nombres_departamento)]
        sexo = azar.randint(0, 1)
        pct_rural = acotar(departamento["pct_rural_defecto"] + azar.gauss(0, 0.1))
        rural = int(pct_rural > 0.5)
        te_provincia = acotar(azar.gauss(prior, 0.04))
        te_distrito = acotar(te_provincia + azar.gauss(0, 0.02))
        dias = azar.randint(0, 1399)
        mes = azar.randint(0, 11)
        edad_imputada = int(azar.random() < 0.05)
        # La deserción depende débilmente de algunas variables; el umbral se
        # recalibra abajo para que la tasa media sea FRACCION_POSITIVOS.
        puntaje = 8 * (te_provincia - prior) + 0.4 * rural - 0.004 * (edad - 40) + azar.gauss(0, 0.5)

        valores = {
            "edad": edad, "dias_desde_inicio": dias, "te_provincia": te_provincia,
            "te_distrito": te_distrito, "edad_imputada": edad_imputada, "sexo_masculino": sexo,
            "zona_rural": rural, "pct_rural_provincia": pct_rural,
            "mes_sin": math.sin(2 * math.pi * mes / 12), "mes_cos": math.cos(2 * math.pi * mes / 12),
            grupo["columna"]: 1, departamento["columna"]: 1,
            fabricantes["columnas"][fabricante]: 1,
        }
        fila = [valores.get(columna, 0) for columna in columnas]
        registros.append((puntaje, [
            f"{valor:.7g}" if isinstance(valor, float) else str(valor) for valor in fila
        ]))

    puntajes = sorted(puntaje for puntaje, _ in registros)
    umbral = puntajes[int(len(puntajes) * (1 - FRACCION_POSITIVOS))]
    texto = [fila + [str(int(puntaje >= umbral))] for puntaje, fila in registros]
    return columnas + [ETIQUETA], texto


def escribir_fragmentos(cabecera, filas, carpeta: Path, fragmentos: int):
    """Reparte las filas en bloques contiguos casi iguales."""
    rutas = []
    base, resto = divmod(len(filas), fragmentos)
    inicio = 0
    for indice in range(fragmentos):
        fin = inicio + base + (1 if indice < resto else 0)
        ruta = carpeta / f"nodo{indice + 1}.csv"
        with ruta.open("w", newline="", encoding="utf-8") as archivo:
            escritor = csv.writer(archivo, lineterminator="\n")
            escritor.writerow(cabecera)
            escritor.writerows(filas[inicio:fin])
        rutas.append((ruta, fin - inicio))
        inicio = fin
    return rutas


def escribir_predicciones(cabecera, filas, ruta: Path):
    """Guarda filas de ejemplo sin la etiqueta para probar /predict."""
    variables = cabecera[:-1]
    ejemplos = [[float(valor) for valor in fila[:-1]] for fila in filas[:FILAS_PREDICCION]]
    contenido = {"columnas": variables, "filas": ejemplos}
    ruta.write_text(json.dumps(contenido, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--filas", type=int, default=20000, help="filas a tomar o generar (defecto 20000)")
    parser.add_argument("--fragmentos", type=int, default=2, help="número de archivos nodoK.csv (defecto 2)")
    parser.add_argument("--entrada", default="data/modelo/train_raw.csv", help="CSV real de entrenamiento")
    parser.add_argument("--salida", default="data/prueba", help="carpeta de salida")
    args = parser.parse_args()

    if args.filas < FILAS_PREDICCION or args.fragmentos < 1 or args.filas < args.fragmentos:
        print(f"Error: --filas debe ser al menos {FILAS_PREDICCION} y no menor que --fragmentos (>= 1).")
        return 1

    entrada = Path(args.entrada)
    if entrada.exists():
        cabecera, filas = leer_reales(entrada, args.filas)
        print(f"Datos reales: {len(filas)} filas de {entrada}")
    else:
        codificacion = cargar_codificacion()
        print(f"AVISO: no existe {entrada}; se generan datos SINTÉTICOS (semilla {SEMILLA}, "
              f"~{FRACCION_POSITIVOS:.0%} de positivos) con las {codificacion['n_variables']} variables de "
              f"{CODIFICACION.relative_to(RAIZ)}.")
        cabecera, filas = generar_sinteticos(args.filas, codificacion)
    if len(filas) < args.fragmentos:
        print("Error: el CSV de entrada tiene menos filas que fragmentos.")
        return 1

    carpeta = Path(args.salida)
    carpeta.mkdir(parents=True, exist_ok=True)
    for ruta, cantidad in escribir_fragmentos(cabecera, filas, carpeta, args.fragmentos):
        print(f"  {ruta}: {cantidad} filas")
    escribir_predicciones(cabecera, filas, carpeta / "predicciones.json")
    positivos = sum(1 for fila in filas if float(fila[-1]) == 1.0)
    print(f"  {carpeta / 'predicciones.json'}: {FILAS_PREDICCION} filas de ejemplo ({len(cabecera) - 1} variables)")
    print(f"Positivos (deserto=1): {positivos / len(filas):.2%}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
