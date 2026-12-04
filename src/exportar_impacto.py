"""Exporta las tablas de codificación y de impacto territorial para la API (issue #47).

Genera en internal/impacto/datos/ (agregados sin datos personales, versionados):
  codificacion.json -> todo lo necesario para armar el vector de 50 variables de una
                       persona descrita con datos legibles (edad, sexo, territorio,
                       fabricante y fecha de 1.ª dosis).
  territorios.json  -> deserción por departamento, provincia y distrito (población
                       completa) con etiquetas legibles, en cascada para los selectores.
  resumen.json      -> cuerpo de GET /impacto/resumen del contrato de la API.

Fuentes (fuera del repo, solo lectura):
  cubo_distritos.parquet, cubo_eda.parquet -> población completa con ventana (30.6 M).
  personas/personas_p*.parquet             -> para recalcular EXACTAMENTE los conteos
                                              de train del target encoding.
  muestra_legible.parquet                  -> para comprobar que los te_* de validación
                                              coinciden con los recalculados.
  tabla_ruralidad.csv, scaler.json, modelo/columnas.json.

Las cifras se contrastan con reports/insights_datos.json y el script termina con
error si no cuadran.
"""
import argparse
import json
import math
import sys
import time
from multiprocessing import Pool
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
from construir_dataset import (CORTES_EDAD, ETIQ_EDAD, FABRICANTES, PORC_TRAIN,
                               SEMILLA_HASH_SPLIT, SUAVIZADO_TE)

FECHA_INICIO_CAMPANA = "2021-02-09"   # INICIO_CAMPANA de construir_dataset.py
FECHA_CORTE = "2025-11-30"            # FECHA_MAX de limpieza_comun.py
ORDEN_FABRICANTES = FABRICANTES + ["OTRO"]
TOLERANCIA_TE = 1e-6                  # te_* de la muestra se guardaron en float32
UMBRAL_TAMANO_INDENT = 1_000_000      # bytes: por encima se escribe sin indent

# Etiquetas legibles: nombres completos de los 25 departamentos ...
ETIQUETA_DEPARTAMENTO = {
    "AMAZONAS": "Amazonas", "ANCASH": "Áncash", "APURIMAC": "Apurímac",
    "AREQUIPA": "Arequipa", "AYACUCHO": "Ayacucho", "CAJAMARCA": "Cajamarca",
    "CALLAO": "Callao", "CUSCO": "Cusco", "HUANCAVELICA": "Huancavelica",
    "HUANUCO": "Huánuco", "ICA": "Ica", "JUNIN": "Junín", "LA LIBERTAD": "La Libertad",
    "LAMBAYEQUE": "Lambayeque", "LIMA": "Lima", "LORETO": "Loreto",
    "MADRE DE DIOS": "Madre de Dios", "MOQUEGUA": "Moquegua", "PASCO": "Pasco",
    "PIURA": "Piura", "PUNO": "Puno", "SAN MARTIN": "San Martín", "TACNA": "Tacna",
    "TUMBES": "Tumbes", "UCAYALI": "Ucayali",
}
# ... y correcciones por palabra (tildes y eñes perdidas al normalizar) para los
# casos más visibles de provincias y distritos.
CORRECCION_PALABRA = {
    "ANCASH": "Áncash", "APURIMAC": "Apurímac", "HUANUCO": "Huánuco", "JUNIN": "Junín",
    "MARTIN": "Martín", "MARANON": "Marañón", "CANETE": "Cañete", "FERRENAFE": "Ferreñafe",
    "HUAROCHIRI": "Huarochirí", "OYON": "Oyón", "JAEN": "Jaén", "CELENDIN": "Celendín",
    "CONTUMAZA": "Contumazá", "BONGARA": "Bongará", "RODRIGUEZ": "Rodríguez",
    "SANCHEZ": "Sánchez", "CARRION": "Carrión", "CACERES": "Cáceres", "RAMON": "Ramón",
    "ROMAN": "Román", "CONCEPCION": "Concepción", "CONVENCION": "Convención",
    "ASUNCION": "Asunción", "UNION": "Unión", "FERMIN": "Fermín", "HUAMALIES": "Huamalíes",
    "HUAYTARA": "Huaytará", "CAMANA": "Camaná", "CARAVELI": "Caravelí", "HUAMAN": "Huamán",
    "CHEPEN": "Chepén", "JULCAN": "Julcán", "CHIMU": "Chimú", "VIRU": "Virú",
    "MORROPON": "Morropón", "AZANGARO": "Azángaro", "HUANCANE": "Huancané", "PURUS": "Purús",
    "BOLIVAR": "Bolívar", "JOSE": "José", "MARIA": "María", "JESUS": "Jesús",
    "ANDRES": "Andrés", "SEBASTIAN": "Sebastián", "JERONIMO": "Jerónimo",
    "NICOLAS": "Nicolás", "TOMAS": "Tomás", "CRISTOBAL": "Cristóbal", "ANGEL": "Ángel",
    "LEON": "León", "PEREZ": "Pérez", "RIO": "Río", "BANOS": "Baños", "PERU": "Perú",
    "ILLIMO": "Íllimo", "LURIN": "Lurín", "RIMAC": "Rímac", "ANCON": "Ancón",
    "BRENA": "Breña", "BELEN": "Belén", "CALLERIA": "Callería", "VICTOR": "Víctor",
    "ASIS": "Asís", "MEJIA": "Mejía", "GARCIA": "García", "DIAZ": "Díaz", "RAUL": "Raúl",
    "AGUSTIN": "Agustín", "FERNANDEZ": "Fernández", "GONZALEZ": "González",
}
# Nombres completos con corrección explícita (prioridad sobre las palabras)
CORRECCION_NOMBRE = {
    "DATEM DEL MARANON": "Datem del Marañón",
    "SAN JUAN DE LURIGANCHO": "San Juan de Lurigancho",
    "LOS BANOS DEL INCA": "Los Baños del Inca",
    "SAN ROMAN": "San Román",
    "MARISCAL RAMON CASTILLA": "Mariscal Ramón Castilla",
}
PALABRAS_MINUSCULA = {"DE", "DEL", "LA", "LAS", "LOS", "Y"}


# ------------------------------ utilidades ----------------------------------
def etiqueta_legible(nombre: str, es_departamento: bool = False) -> str:
    """Convierte un nombre normalizado (MAYÚSCULAS sin tildes) en texto para mostrar."""
    if es_departamento and nombre in ETIQUETA_DEPARTAMENTO:
        return ETIQUETA_DEPARTAMENTO[nombre]
    if nombre in CORRECCION_NOMBRE:
        return CORRECCION_NOMBRE[nombre]
    palabras = []
    for posicion, palabra in enumerate(nombre.split(" ")):
        if posicion > 0 and palabra in PALABRAS_MINUSCULA:
            palabras.append(palabra.lower())
        elif palabra in CORRECCION_PALABRA:
            palabras.append(CORRECCION_PALABRA[palabra])
        else:
            palabras.append("-".join(p.capitalize() for p in palabra.split("-")))
    return " ".join(palabras)


def columna_departamento(departamento: str) -> str:
    """Nombre de la columna one-hot de un departamento (igual que exportar_para_modelo.py)."""
    return "dep_" + departamento.replace(" ", "_")


def tasa(desertores: float, personas: float) -> float:
    return float(desertores / personas) if personas else 0.0


def redondear(valor: float, decimales: int = 4) -> float:
    return float(round(valor, decimales))


def escribir_json(datos: dict, ruta: Path) -> int:
    """Escribe con indent=1; si pasa de ~1 MB, lo reescribe compacto. Devuelve bytes."""
    texto = json.dumps(datos, ensure_ascii=False, indent=1)
    if len(texto.encode("utf-8")) > UMBRAL_TAMANO_INDENT:
        texto = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
    ruta.write_text(texto + "\n", encoding="utf-8")
    return ruta.stat().st_size


def fallar(mensaje: str):
    print(f"ERROR: {mensaje}", file=sys.stderr)
    sys.exit(1)


# ------------------------- conteos exactos de train -------------------------
def _contar_particion(archivo: Path):
    """Replica el split train/valid de construir_dataset.py y cuenta por territorio."""
    df = pd.read_parquet(archivo, columns=["uuid", "con_ventana", "departamento", "provincia",
                                           "distrito", "deserto", "fabricante_d1"])
    df = df[df["con_ventana"] == 1]
    h2 = (df["uuid"].to_numpy().astype(np.uint64) * SEMILLA_HASH_SPLIT) ^ np.uint64(0x9E3779B97F4A7C15)
    u2 = (h2 >> np.uint64(11)).astype(np.float64) / float(2 ** 53)
    tr = df[(u2 * 100) < PORC_TRAIN]
    te_prov = tr.groupby(["departamento", "provincia"])["deserto"].agg(["size", "sum"])
    te_dist = tr.groupby(["departamento", "provincia", "distrito"])["deserto"].agg(["size", "sum"])
    fabricantes = df["fabricante_d1"].fillna("<nulo>").value_counts()
    return te_prov, te_dist, fabricantes, len(df)


def contar_train(carpeta_personas: Path, workers: int):
    archivos = sorted(carpeta_personas.glob("personas_p*.parquet"))
    if not archivos:
        return None
    with Pool(workers) as pool:
        res = pool.map(_contar_particion, archivos)
    sumar = lambda lista: pd.concat(lista).groupby(level=list(range(lista[0].index.nlevels))).sum()
    return {"te_prov": sumar([r[0] for r in res]), "te_dist": sumar([r[1] for r in res]),
            "fabricantes": pd.concat([r[2] for r in res]).groupby(level=0).sum(),
            "personas": sum(r[3] for r in res)}


# ------------------------------ codificación --------------------------------
def tabla_rural_provincias(ruta_rural: Path, provincias: pd.DataFrame) -> pd.DataFrame:
    """pct_rural_provincia y zona_rural con la misma regla y respaldos que construir_dataset.py."""
    rural = pd.read_csv(ruta_rural)
    rural["pct"] = rural["rural"] / (rural["urbano"] + rural["rural"])
    por_dep = rural.groupby("departamento")[["urbano", "rural"]].sum()
    pct_dep = (por_dep["rural"] / (por_dep["rural"] + por_dep["urbano"])).to_dict()
    pct_global = float(rural["rural"].sum() / (rural["rural"].sum() + rural["urbano"].sum()))
    t = provincias.merge(rural[["departamento", "provincia", "pct", "zona_rural"]],
                         on=["departamento", "provincia"], how="left")
    t["sin_censo"] = t["pct"].isna()
    t["pct"] = t["pct"].fillna(t["departamento"].map(pct_dep)).fillna(pct_global)
    t["zona_rural"] = np.where(t["sin_censo"], (t["pct"] > 0.5).astype(int), t["zona_rural"]).astype(int)
    return t, pct_dep, pct_global


def construir_codificacion(a, cubo_dist: pd.DataFrame, muestra: pd.DataFrame, conteos):
    columnas = json.loads(Path(a.columnas).read_text(encoding="utf-8"))["columnas_features"]
    escalador = json.loads(Path(a.scaler).read_text(encoding="utf-8"))
    prior = float(escalador["prior_te"])
    if float(escalador["suavizado_te"]) != SUAVIZADO_TE:
        fallar(f"scaler.json usa suavizado {escalador['suavizado_te']} y el código {SUAVIZADO_TE}")

    provincias = cubo_dist[["departamento", "provincia"]].drop_duplicates().reset_index(drop=True)
    distritos = cubo_dist[["departamento", "provincia", "distrito"]].drop_duplicates().reset_index(drop=True)
    rural_prov, pct_dep, pct_global = tabla_rural_provincias(Path(a.ruralidad), provincias)

    valid = muestra[muestra["train"] == 0]
    te_valid_prov = valid.groupby(["departamento", "provincia"])["te_provincia"].agg(["min", "max"])
    te_valid_dist = valid.groupby(["departamento", "provincia", "distrito"])["te_distrito"].agg(["min", "max"])
    if (te_valid_prov["max"] - te_valid_prov["min"]).max() > 0 or \
       (te_valid_dist["max"] - te_valid_dist["min"]).max() > 0:
        fallar("los te_* de validación no son constantes por territorio en muestra_legible")
    print(f"[codificación] te_* constantes en validación: {len(te_valid_prov)} provincias, "
          f"{len(te_valid_dist)} distritos", flush=True)

    def suavizar(tabla, claves_df, claves):
        j = claves_df.merge(tabla, left_on=claves, right_index=True, how="left")
        n, s = j["size"].fillna(0).to_numpy(), j["sum"].fillna(0).to_numpy()
        return (s + SUAVIZADO_TE * prior) / (n + SUAVIZADO_TE), n, s

    if conteos is not None:
        prior_recalc = float(conteos["te_prov"]["sum"].sum() / conteos["te_prov"]["size"].sum())
        if abs(prior_recalc - prior) > 1e-12:
            fallar(f"prior recalculado {prior_recalc} distinto de scaler.json {prior}")
        provincias["te"], provincias["n_train"], provincias["desertores_train"] = \
            suavizar(conteos["te_prov"], provincias, ["departamento", "provincia"])
        distritos["te"], distritos["n_train"], distritos["desertores_train"] = \
            suavizar(conteos["te_dist"], distritos, ["departamento", "provincia", "distrito"])
        provincias["aproximado"] = False
        distritos["aproximado"] = False
    else:
        # Respaldo sin particiones: valor exacto de la muestra si hay filas de validación;
        # si no, conteos de train estimados como PORC_TRAIN % de la población.
        print("[codificación] AVISO: sin data/personas, te_* de territorios sin validación aproximados")
        for tabla_terr, claves, te_valid in ((provincias, ["departamento", "provincia"], te_valid_prov),
                                             (distritos, ["departamento", "provincia", "distrito"], te_valid_dist)):
            pob = cubo_dist.groupby(claves)[["personas", "desertores"]].sum() * PORC_TRAIN / 100
            pob.columns = ["size", "sum"]
            estimado, n, s = suavizar(pob, tabla_terr, claves)
            exacto = tabla_terr.merge(te_valid, left_on=claves, right_index=True, how="left")["min"].to_numpy()
            tabla_terr["aproximado"] = np.isnan(exacto)
            tabla_terr["te"] = np.where(np.isnan(exacto), estimado, exacto)
            tabla_terr["n_train"], tabla_terr["desertores_train"] = np.round(n), np.round(s)

    # Comprobación: lo recalculado coincide con lo que el modelo vio en validación
    for tabla_terr, claves, te_valid, nombre in (
            (provincias, ["departamento", "provincia"], te_valid_prov, "provincia"),
            (distritos, ["departamento", "provincia", "distrito"], te_valid_dist, "distrito")):
        j = tabla_terr.merge(te_valid, left_on=claves, right_index=True, how="inner")
        dif = float(np.abs(j["te"] - j["min"]).max())
        if dif > TOLERANCIA_TE:
            fallar(f"te_{nombre} recalculado difiere de la muestra (máx {dif:.2e})")
        print(f"[codificación] te_{nombre}: {len(j)} territorios cotejados con validación, "
              f"diferencia máx {dif:.2e}", flush=True)

    # pct_rural/zona_rural: comprobar contra la muestra y contra cubo_distritos
    m_prov = muestra.groupby(["departamento", "provincia"])[["pct_rural_provincia", "zona_rural"]].first()
    j = rural_prov.merge(m_prov, left_on=["departamento", "provincia"], right_index=True, how="inner")
    if np.abs(j["pct"] - j["pct_rural_provincia"]).max() > 1e-6 or (j["zona_rural_x"] != j["zona_rural_y"]).any():
        fallar("pct_rural_provincia/zona_rural no coinciden con muestra_legible")
    zona_cubo = cubo_dist.groupby(["departamento", "provincia"])["zona_rural"].first()
    j = rural_prov.merge(zona_cubo.rename("zona_cubo"), left_on=["departamento", "provincia"], right_index=True)
    if (j["zona_rural"] != j["zona_cubo"]).any():
        fallar("zona_rural no coincide con cubo_distritos")

    rural_idx = rural_prov.set_index(["departamento", "provincia"])
    prov_json = {}
    for fila in provincias.itertuples(index=False):
        r = rural_idx.loc[(fila.departamento, fila.provincia)]
        entrada = {"te_provincia": float(fila.te), "pct_rural_provincia": float(r["pct"]),
                   "zona_rural": int(r["zona_rural"]), "n_train": int(fila.n_train),
                   "desertores_train": int(fila.desertores_train)}
        if bool(r["sin_censo"]):
            entrada["sin_censo"] = True
        if fila.aproximado:
            entrada["aproximado"] = True
        prov_json[f"{fila.departamento}|{fila.provincia}"] = entrada
    dist_json = {}
    for fila in distritos.itertuples(index=False):
        entrada = {"te_distrito": float(fila.te), "n_train": int(fila.n_train),
                   "desertores_train": int(fila.desertores_train)}
        if fila.aproximado:
            entrada["aproximado"] = True
        dist_json[f"{fila.departamento}|{fila.provincia}|{fila.distrito}"] = entrada

    departamentos = sorted(cubo_dist["departamento"].unique())
    dep_json = {}
    for d in departamentos:
        col = columna_departamento(d)
        if col not in columnas:
            fallar(f"el departamento {d} no tiene columna {col} en columnas.json")
        pct = float(pct_dep.get(d, pct_global))
        dep_json[d] = {"columna": col, "pct_rural_defecto": pct, "zona_rural_defecto": int(pct > 0.5),
                       "sin_censo": d not in pct_dep}

    fab_observados = {}
    if conteos is not None:
        fab_observados = {str(k): int(v) for k, v in conteos["fabricantes"].sort_values(ascending=False).items()}
    otros = sorted(f for f in fab_observados if f not in FABRICANTES)

    codificacion = {
        "descripcion": "Tablas para armar el vector de 50 variables del modelo a partir de datos legibles.",
        "columnas": columnas,
        "n_variables": len(columnas),
        "fecha_inicio_campana": FECHA_INICIO_CAMPANA,
        "fecha_corte": FECHA_CORTE,
        "formulas": (
            f"edad = edad en años (float); edad_imputada = 0 para datos ingresados. "
            f"sexo_masculino = 1 si sexo == 'MASCULINO', si no 0. "
            f"dias_desde_inicio = max(0, días entre {FECHA_INICIO_CAMPANA} y fecha_primera_dosis). "
            f"mes = mes calendario (1-12) de fecha_primera_dosis; mes_sin = sin(2*pi*mes/12); "
            f"mes_cos = cos(2*pi*mes/12). "
            f"grupo_etario: intervalo [corte_i, corte_i+1) de cortes_edad; se marca 1 en su columna ge_*. "
            f"fabricante en la lista -> fab_<FABRICANTE> = 1; cualquier otro valor -> fab_OTRO = 1. "
            f"dep_* = 1 en la columna del departamento (espacios -> '_'; CALLAO y LIMA son columnas distintas). "
            f"te_provincia y te_distrito: valor de la tabla del territorio; si no existe, "
            f"(desertores_train + {SUAVIZADO_TE:g} * prior) / (n_train + {SUAVIZADO_TE:g}) con n_train = 0, es decir prior. "
            f"pct_rural_provincia y zona_rural: tabla de provincias; si la provincia no existe, "
            f"pct_rural_defecto y zona_rural_defecto del departamento (zona_rural = pct > 0.5). "
            f"El vector va SIN estandarizar: el escalador está dentro del modelo."),
        "sexo": {"columna": "sexo_masculino", "valor_1": "MASCULINO", "valores": ["FEMENINO", "MASCULINO"]},
        "edad": {"columna": "edad", "minimo": 0, "maximo": 110, "cortes_edad": CORTES_EDAD,
                 "grupos": [{"grupo": g, "desde": CORTES_EDAD[i], "hasta_excluido": CORTES_EDAD[i + 1],
                             "columna": f"ge_{g}"} for i, g in enumerate(ETIQ_EDAD)]},
        "fabricantes": {"columnas": {f: f"fab_{f}" for f in ORDEN_FABRICANTES},
                        "otro": "fab_OTRO",
                        "observados_con_ventana": fab_observados,
                        "observados_en_otro": otros,
                        "nota": "Cualquier fabricante fuera de la lista cae en OTRO. En los datos limpios "
                                "no hay ninguno: OTRO quedó vacío en el entrenamiento."},
        "departamentos": dep_json,
        "provincias": prov_json,
        "distritos": dist_json,
        "defecto": {"prior_te": prior, "suavizado_te": SUAVIZADO_TE, "te_provincia": prior,
                    "te_distrito": prior, "pct_rural_global": pct_global,
                    "zona_rural_global": int(pct_global > 0.5)},
        "origen": {"te": "exacto: conteos de train recalculados desde data/personas con el mismo hash "
                         "de split que construir_dataset.py" if conteos is not None else
                         "mixto: valor exacto de validación cuando existe; aproximado en el resto",
                   "ruralidad": "tabla_ruralidad.csv (Censo 2017); MADRE DE DIOS sin dato -> pct global"},
    }
    return codificacion, rural_prov


# ------------------------------ territorios ---------------------------------
def construir_territorios(cubo_dist: pd.DataFrame, rural_prov: pd.DataFrame):
    rural_idx = rural_prov.set_index(["departamento", "provincia"])
    departamentos = []
    for dep, sub_dep in cubo_dist.groupby("departamento", sort=True):
        provincias = []
        personas_rurales = 0
        for prov, sub_prov in sub_dep.groupby("provincia", sort=True):
            r = rural_idx.loc[(dep, prov)]
            zona, pct = int(r["zona_rural"]), float(r["pct"])
            distritos = [{"nombre": str(f.distrito), "etiqueta": etiqueta_legible(str(f.distrito)),
                          "personas": int(f.personas), "desertores": int(f.desertores),
                          "tasa": redondear(tasa(f.desertores, f.personas)), "zona_rural": bool(zona),
                          "pct_rural": redondear(pct)}
                         for f in sub_prov.sort_values("distrito").itertuples(index=False)]
            personas, desertores = int(sub_prov["personas"].sum()), int(sub_prov["desertores"].sum())
            personas_rurales += personas if zona else 0
            entrada = {"nombre": prov, "etiqueta": etiqueta_legible(prov), "personas": personas,
                       "desertores": desertores, "tasa": redondear(tasa(desertores, personas)),
                       "zona_rural": bool(zona), "pct_rural": redondear(pct)}
            if bool(r["sin_censo"]):
                entrada["sin_censo"] = True
            entrada["distritos"] = distritos
            provincias.append(entrada)
        personas, desertores = int(sub_dep["personas"].sum()), int(sub_dep["desertores"].sum())
        pct_dep = personas_rurales / personas
        departamentos.append({"nombre": dep, "etiqueta": etiqueta_legible(dep, es_departamento=True),
                              "personas": personas, "desertores": desertores,
                              "tasa": redondear(tasa(desertores, personas)),
                              "zona_rural": pct_dep > 0.5, "pct_rural": redondear(pct_dep),
                              "provincias": provincias})
    total_p, total_d = int(cubo_dist["personas"].sum()), int(cubo_dist["desertores"].sum())
    return {"descripcion": "Deserción de 2.ª dosis por territorio (población completa con ventana de 90 días). "
                           "En departamento, pct_rural = proporción de personas en provincias rurales; "
                           "en provincia y distrito, pct_rural = población rural de la provincia (Censo 2017).",
            "promedio_nacional": redondear(tasa(total_d, total_p)),
            "personas": total_p, "desertores": total_d,
            "departamentos": departamentos}


# ------------------------------ resumen -------------------------------------
def construir_resumen(cubo_dist: pd.DataFrame, cubo_eda: pd.DataFrame, ruta_metricas: Path):
    personas, desertores = int(cubo_dist["personas"].sum()), int(cubo_dist["desertores"].sum())
    zona = cubo_dist.groupby("zona_rural")[["personas", "desertores"]].sum()
    n_r, d_r = int(zona.loc[1, "personas"]), int(zona.loc[1, "desertores"])
    n_u, d_u = int(zona.loc[0, "personas"]), int(zona.loc[0, "desertores"])
    p_r, p_u = d_r / n_r, d_u / n_u
    diferencia = p_r - p_u
    error = math.sqrt(p_r * (1 - p_r) / n_r + p_u * (1 - p_u) / n_u)
    ic95 = (diferencia - 1.96 * error, diferencia + 1.96 * error)

    metricas = json.loads(ruta_metricas.read_text(encoding="utf-8"))
    prueba = metricas["metricas_prueba"]

    edad_zona = cubo_eda.groupby(["grupo_etario", "zona_rural"])[["personas", "desertores"]].sum()
    por_edad_zona = []
    for g in ETIQ_EDAD:
        u, r = edad_zona.loc[(g, 0)], edad_zona.loc[(g, 1)]
        t_u, t_r = tasa(u["desertores"], u["personas"]), tasa(r["desertores"], r["personas"])
        por_edad_zona.append({"grupo": g, "tasa_urbana": redondear(t_u, 3), "tasa_rural": redondear(t_r, 3),
                              "razon": redondear(t_r / t_u, 2), "personas_urbana": int(u["personas"]),
                              "personas_rural": int(r["personas"])})
    fab = cubo_eda.groupby("fab_agrupado")[["personas", "desertores"]].sum()
    por_fabricante = [{"fabricante": f, "personas": int(fab.loc[f, "personas"]),
                       "tasa": redondear(tasa(fab.loc[f, "desertores"], fab.loc[f, "personas"]), 3)}
                      for f in ORDEN_FABRICANTES if f in fab.index]
    trim = cubo_eda.groupby("trimestre_d1")[["personas", "desertores"]].sum().sort_index()
    por_trimestre = [{"trimestre": t, "personas": int(f.personas), "tasa": redondear(tasa(f.desertores, f.personas), 3)}
                     for t, f in zip(trim.index, trim.itertuples(index=False))]

    resumen = {
        "personas": personas, "desertores": desertores, "tasa": redondear(desertores / personas),
        "rural": {"personas": n_r, "desertores": d_r, "tasa": redondear(p_r)},
        "urbana": {"personas": n_u, "desertores": d_u, "tasa": redondear(p_u)},
        "riesgo_relativo": redondear(p_r / p_u, 2),
        "diferencia_pp": redondear(100 * diferencia, 2),
        "ic95_pp": [redondear(100 * ic95[0], 2), redondear(100 * ic95[1], 2)],
        "modelo_referencia": {"auc": redondear(prueba["auc"], 3),
                              "sensibilidad": redondear(prueba["sensibilidad"], 3),
                              "umbral": float(metricas["umbral"]),
                              "fuente": "reports/go/completo_metricas.json (mitad de prueba)"},
        "por_edad_zona": por_edad_zona,
        "por_fabricante": por_fabricante,
        "por_trimestre": por_trimestre,
    }
    exactos = {"tasa": desertores / personas, "tasa_rural": p_r, "tasa_urbana": p_u,
               "riesgo_relativo": p_r / p_u, "diferencia_pp": 100 * diferencia,
               "ic95_pp": [100 * ic95[0], 100 * ic95[1]]}
    return resumen, exactos


# ------------------------------ verificación --------------------------------
def verificar_insights(ruta: Path, resumen: dict, exactos: dict, territorios: dict, cubo_eda: pd.DataFrame):
    """Contrasta las cifras con reports/insights_datos.json; falla si algo no cuadra."""
    ins = json.loads(ruta.read_text(encoding="utf-8"))
    errores = []

    def comparar(nombre, obtenido, esperado, tol=1e-9):
        if abs(obtenido - esperado) > tol:
            errores.append(f"{nombre}: obtenido {obtenido} y esperado {esperado}")

    g, rv = ins["global"], ins["rural_vs_urbano"]
    comparar("personas", resumen["personas"], g["personas"], 0)
    comparar("desertores", resumen["desertores"], g["desertores"], 0)
    comparar("tasa", exactos["tasa"], g["tasa"])
    comparar("personas_rural", resumen["rural"]["personas"], rv["personas_rural"], 0)
    comparar("personas_urbana", resumen["urbana"]["personas"], rv["personas_urbana"], 0)
    comparar("tasa_rural", exactos["tasa_rural"], rv["tasa_rural"])
    comparar("tasa_urbana", exactos["tasa_urbana"], rv["tasa_urbana"])
    comparar("riesgo_relativo", exactos["riesgo_relativo"], rv["riesgo_relativo"])
    comparar("diferencia_pp", exactos["diferencia_pp"], rv["diferencia_pp"])
    comparar("ic95_inf", exactos["ic95_pp"][0], rv["ic95_diff_pp"][0], 1e-6)
    comparar("ic95_sup", exactos["ic95_pp"][1], rv["ic95_diff_pp"][1], 1e-6)
    comparar("cubo_eda personas", int(cubo_eda["personas"].sum()), g["personas"], 0)
    comparar("cubo_eda desertores", int(cubo_eda["desertores"].sum()), g["desertores"], 0)

    provincias = {(d["nombre"], p["nombre"]): p for d in territorios["departamentos"] for p in d["provincias"]}
    distritos = {(d["nombre"], p["nombre"], x["nombre"]): x for d in territorios["departamentos"]
                 for p in d["provincias"] for x in p["distritos"]}
    for e in ins["top5_distritos"]:
        x = distritos.get((e["departamento"], e["provincia"], e["distrito"]))
        if x is None:
            errores.append(f"distrito del top 5 ausente: {e['distrito']}")
            continue
        comparar(f"personas {e['distrito']}", x["personas"], e["personas"], 0)
        comparar(f"tasa {e['distrito']}", x["tasa"], e["tasa"], 5e-5)
    rurales = sorted(((p["desertores"] / p["personas"], k) for k, p in provincias.items() if p["zona_rural"]),
                     reverse=True)[:5]
    esperado = [(e["departamento"], e["provincia"]) for e in ins["top5_prov_rurales"]]
    if [k for _, k in rurales] != esperado:
        errores.append(f"top 5 provincias rurales: obtenido {[k for _, k in rurales]}, esperado {esperado}")
    for e in ins["top5_prov_rurales"]:
        p = provincias[(e["departamento"], e["provincia"])]
        comparar(f"personas {e['provincia']}", p["personas"], e["personas"], 0)
        comparar(f"tasa {e['provincia']}", p["tasa"], e["tasa"], 5e-5)
    if errores:
        fallar("las cifras no cuadran con insights_datos.json:\n  " + "\n  ".join(errores))
    print("[verificación] cifras cuadran con reports/insights_datos.json "
          f"(personas, desertores, tasas, RR, IC 95 %, top 5 distritos y provincias rurales)", flush=True)


# ------------------------------ orquestación --------------------------------
def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--cubo-distritos", default="../data/cubo_distritos.parquet")
    ap.add_argument("--cubo-eda", default="../data/cubo_eda.parquet")
    ap.add_argument("--muestra", default="../data/muestra_legible.parquet")
    ap.add_argument("--personas", default="../data/personas",
                    help="particiones para conteos exactos de train (si no existen, se aproxima)")
    ap.add_argument("--ruralidad", default="../data/tabla_ruralidad.csv")
    ap.add_argument("--scaler", default="../data/scaler.json")
    ap.add_argument("--columnas", default="../data/modelo/columnas.json")
    ap.add_argument("--metricas", default="reports/go/completo_metricas.json")
    ap.add_argument("--insights", default="reports/insights_datos.json")
    ap.add_argument("--salida", default="internal/impacto/datos")
    ap.add_argument("--workers", type=int, default=6)
    a = ap.parse_args()

    t0 = time.time()
    salida = Path(a.salida)
    salida.mkdir(parents=True, exist_ok=True)
    cubo_dist = pd.read_parquet(a.cubo_distritos)
    cubo_dist["distrito"] = cubo_dist["distrito"].astype(str)
    cubo_eda = pd.read_parquet(a.cubo_eda)
    muestra = pd.read_parquet(a.muestra, columns=["train", "departamento", "provincia", "distrito",
                                                  "te_provincia", "te_distrito", "pct_rural_provincia",
                                                  "zona_rural"])
    muestra["distrito"] = muestra["distrito"].astype(str)
    muestra[["te_provincia", "te_distrito", "pct_rural_provincia"]] = \
        muestra[["te_provincia", "te_distrito", "pct_rural_provincia"]].astype("float64")

    conteos = None
    if Path(a.personas).is_dir():
        conteos = contar_train(Path(a.personas), a.workers)
    if conteos is not None:
        if conteos["personas"] != int(cubo_dist["personas"].sum()):
            fallar(f"personas en particiones ({conteos['personas']}) distinto de cubo_distritos")
        print(f"[conteos] {conteos['personas']:,} personas con ventana | {time.time() - t0:.0f}s", flush=True)

    codificacion, rural_prov = construir_codificacion(a, cubo_dist, muestra, conteos)
    territorios = construir_territorios(cubo_dist, rural_prov)
    resumen, exactos = construir_resumen(cubo_dist, cubo_eda, Path(a.metricas))
    verificar_insights(Path(a.insights), resumen, exactos, territorios, cubo_eda)

    for nombre, datos in (("codificacion.json", codificacion), ("territorios.json", territorios),
                          ("resumen.json", resumen)):
        tamano = escribir_json(datos, salida / nombre)
        print(f"[salida] {salida / nombre}: {tamano / 1024:.1f} KiB", flush=True)
    aproximados = sum(1 for v in list(codificacion["provincias"].values()) +
                      list(codificacion["distritos"].values()) if v.get("aproximado"))
    print(f"[fin] provincias={len(codificacion['provincias'])} distritos={len(codificacion['distritos'])} "
          f"aproximados={aproximados} | {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
