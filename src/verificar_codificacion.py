"""Verifica que codificacion.json reproduce el vector de 50 variables del modelo.

Toma N personas aleatorias (semilla 42) de la mitad de validación de
muestra_legible.parquet, recupera sus datos legibles crudos (fecha de 1.ª dosis,
fabricante, sexo y territorio) de data/personas por UUID, arma el vector SOLO con
codificacion.json y lo compara, columna a columna, con la fila correspondiente de
data/modelo/valid_raw.csv (lo que el modelo vio). Tolerancia absoluta 1e-4.

También comprueba que docs/ejemplos/prueba-p1.json es reproducible e indica a qué
provincia y distrito corresponden sus te_*.
"""
import argparse
import json
import math
import sys
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

TOLERANCIA = 1e-4
EPOCA = date(1970, 1, 1)


def construir_vector(cod: dict, persona: dict) -> list:
    """Arma el vector sin estandarizar a partir de datos legibles.

    persona: edad, sexo, departamento, provincia, distrito, fabricante,
    fecha_primera_dosis (datetime.date). Implementación de referencia para la API.
    """
    columnas = cod["columnas"]
    valores = dict.fromkeys(columnas, 0.0)
    dep, prov, dist = persona["departamento"], persona["provincia"], persona["distrito"]
    info_dep = cod["departamentos"][dep]
    info_prov = cod["provincias"].get(f"{dep}|{prov}")
    info_dist = cod["distritos"].get(f"{dep}|{prov}|{dist}")
    defecto = cod["defecto"]

    edad = float(persona["edad"])
    valores["edad"] = edad
    valores["edad_imputada"] = 0.0
    valores["sexo_masculino"] = 1.0 if persona["sexo"] == cod["sexo"]["valor_1"] else 0.0

    inicio = date.fromisoformat(cod["fecha_inicio_campana"])
    fecha = persona["fecha_primera_dosis"]
    valores["dias_desde_inicio"] = float(max(0, (fecha - inicio).days))
    valores["mes_sin"] = math.sin(2 * math.pi * fecha.month / 12)
    valores["mes_cos"] = math.cos(2 * math.pi * fecha.month / 12)

    for grupo in cod["edad"]["grupos"]:
        if grupo["desde"] <= edad < grupo["hasta_excluido"]:
            valores[grupo["columna"]] = 1.0
    columna_fab = cod["fabricantes"]["columnas"].get(persona["fabricante"], cod["fabricantes"]["otro"])
    valores[columna_fab] = 1.0
    valores[info_dep["columna"]] = 1.0

    valores["te_provincia"] = info_prov["te_provincia"] if info_prov else defecto["te_provincia"]
    valores["te_distrito"] = info_dist["te_distrito"] if info_dist else defecto["te_distrito"]
    valores["pct_rural_provincia"] = info_prov["pct_rural_provincia"] if info_prov else info_dep["pct_rural_defecto"]
    valores["zona_rural"] = float(info_prov["zona_rural"] if info_prov else info_dep["zona_rural_defecto"])
    return [valores[c] for c in columnas]


def datos_crudos(carpeta_personas: Path, uuids: set) -> pd.DataFrame:
    """Busca por UUID la fecha, fabricante, sexo y territorio originales."""
    partes = []
    for archivo in sorted(carpeta_personas.glob("personas_p*.parquet")):
        df = pd.read_parquet(archivo, columns=["uuid", "fecha_d1", "fabricante_d1", "sexo",
                                               "departamento", "provincia", "distrito", "con_ventana"])
        partes.append(df[df["uuid"].isin(uuids) & (df["con_ventana"] == 1)])
    return pd.concat(partes).set_index("uuid")


def verificar_muestra(a, cod: dict) -> bool:
    muestra = pd.read_parquet(a.muestra, columns=["uuid", "train", "edad", "edad_imputada"])
    valid = muestra[muestra["train"] == 0].reset_index(drop=True)
    referencia = pd.read_csv(a.valid_raw)
    if len(referencia) != len(valid):
        print(f"ERROR: valid_raw.csv tiene {len(referencia)} filas y la validación de la muestra {len(valid)}")
        return False
    if list(referencia.columns[:-1]) != cod["columnas"]:
        print("ERROR: el orden de columnas de valid_raw.csv no coincide con codificacion.json")
        return False

    rng = np.random.default_rng(a.semilla)
    indices = np.sort(rng.choice(len(valid), size=a.n, replace=False))
    crudos = datos_crudos(Path(a.personas), set(valid.loc[indices, "uuid"].tolist()))

    coinciden, imputadas, fallos_por_columna = 0, 0, {}
    for i in indices:
        fila = valid.loc[i]
        c = crudos.loc[fila["uuid"]]
        persona = {"edad": float(fila["edad"]), "sexo": c["sexo"], "departamento": c["departamento"],
                   "provincia": c["provincia"], "distrito": str(c["distrito"]),
                   "fabricante": c["fabricante_d1"],
                   "fecha_primera_dosis": date.fromordinal(EPOCA.toordinal() + int(c["fecha_d1"]))}
        vector = np.array(construir_vector(cod, persona))
        esperado = referencia.iloc[i, :-1].to_numpy(dtype=float)
        if fila["edad_imputada"] == 1:
            imputadas += 1
            vector[cod["columnas"].index("edad_imputada")] = 1.0   # dato no legible
        diferentes = np.abs(vector - esperado) > TOLERANCIA
        if diferentes.any():
            for col in np.array(cod["columnas"])[diferentes]:
                fallos_por_columna[col] = fallos_por_columna.get(col, 0) + 1
        else:
            coinciden += 1
    print(f"[muestra] {coinciden} de {len(indices)} vectores coinciden (tolerancia {TOLERANCIA:g}, "
          f"semilla {a.semilla}); con edad imputada: {imputadas}")
    if fallos_por_columna:
        print(f"[muestra] columnas con diferencias: {fallos_por_columna}")
    return coinciden == len(indices)


def verificar_ejemplo(a, cod: dict) -> bool:
    """Busca el territorio de prueba-p1.json y reconstruye su vector."""
    ejemplo = json.loads(Path(a.ejemplo).read_text(encoding="utf-8"))["entrada"]
    columnas = cod["columnas"]
    valor = dict(zip(columnas, ejemplo))
    dep = next(d for d, info in cod["departamentos"].items() if valor[info["columna"]] == 1)
    candidatos = []
    for clave, info_dist in cod["distritos"].items():
        d, p, x = clave.split("|")
        info_prov = cod["provincias"][f"{d}|{p}"]
        if d == dep and abs(info_prov["te_provincia"] - valor["te_provincia"]) < 5e-5 \
                and abs(info_dist["te_distrito"] - valor["te_distrito"]) < 5e-5 \
                and info_prov["zona_rural"] == valor["zona_rural"]:
            candidatos.append((d, p, x))
    if len(candidatos) != 1:
        print(f"ERROR: prueba-p1.json no identifica un único distrito: {candidatos}")
        return False
    d, p, x = candidatos[0]
    fabricante = next(f for f, col in cod["fabricantes"]["columnas"].items() if valor[col] == 1)
    fecha = date.fromisoformat(cod["fecha_inicio_campana"]).toordinal() + int(valor["dias_desde_inicio"])
    persona = {"edad": valor["edad"], "sexo": "MASCULINO" if valor["sexo_masculino"] else "FEMENINO",
               "departamento": d, "provincia": p, "distrito": x, "fabricante": fabricante,
               "fecha_primera_dosis": date.fromordinal(fecha)}
    vector = np.array(construir_vector(cod, persona))
    # el ejemplo redondea te_* a 4 decimales y pct_rural a 1 decimal
    tolerancia = np.full(len(columnas), TOLERANCIA)
    for col, tol in (("te_provincia", 5e-5), ("te_distrito", 5e-5), ("pct_rural_provincia", 0.05),
                     ("mes_cos", 5e-4)):
        tolerancia[columnas.index(col)] = tol
    diferentes = [c for c, dif, tol in zip(columnas, np.abs(vector - np.array(ejemplo)), tolerancia) if dif > tol]
    print(f"[prueba-p1] {persona['sexo'].lower()} de {persona['edad']:g} años, {d} / {p} / {x}, "
          f"fabricante {fabricante}, 1.ª dosis {persona['fecha_primera_dosis']} "
          f"(te_provincia={vector[2]:.6f}, te_distrito={vector[3]:.6f}, pct_rural={vector[7]:.4f})")
    if diferentes:
        print(f"ERROR: prueba-p1.json no se reproduce en {diferentes}")
        return False
    print("[prueba-p1] reproducible con codificacion.json")
    return True


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--codificacion", default="internal/impacto/datos/codificacion.json")
    ap.add_argument("--muestra", default="../data/muestra_legible.parquet")
    ap.add_argument("--personas", default="../data/personas")
    ap.add_argument("--valid-raw", default="../data/modelo/valid_raw.csv")
    ap.add_argument("--ejemplo", default="docs/ejemplos/prueba-p1.json")
    ap.add_argument("--n", type=int, default=1000)
    ap.add_argument("--semilla", type=int, default=42)
    a = ap.parse_args()
    cod = json.loads(Path(a.codificacion).read_text(encoding="utf-8"))
    correcto = verificar_muestra(a, cod)
    correcto = verificar_ejemplo(a, cod) and correcto
    if not correcto:
        sys.exit(1)


if __name__ == "__main__":
    main()
