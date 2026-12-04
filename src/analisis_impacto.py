"""Análisis de impacto social del TB2 (issue #55).

Responde con cifras exactas «¿qué grupos y zonas tienen mayor probabilidad de
no volver por su segunda dosis y dónde enviar brigadas primero?» a partir de
los agregados versionados ``internal/impacto/datos/resumen.json`` y
``territorios.json`` (población completa con ventana de 90 días). Solo usa la
biblioteca estándar.

Salidas:

- ``reports/tb2/impacto_resultados.json``: todas las cifras calculadas.
- Con ``--actualizar-doc``: reescribe en ``docs/respuesta_impacto_social.md``
  los bloques entre ``<!-- inicio:NOMBRE -->`` y ``<!-- fin:NOMBRE -->`` con las
  tablas generadas aquí (el texto fuera de los bloques no se toca).
- Con ``--verificar-doc``: falla (código 1) si algún bloque del documento no
  coincide con lo que se genera ahora, o si una cifra del texto (número con
  separador de miles o con coma decimal) no aparece en ningún bloque generado.

Uso, desde la raíz del repo:

    python src/analisis_impacto.py --actualizar-doc
    python src/analisis_impacto.py --verificar-doc

Los escenarios de recuperación son **supuestos** (porcentajes fijos de
desertores que una campaña lograría vacunar), no resultados medidos.
"""

import argparse
import json
import math
import re
import sys
from pathlib import Path

Z95 = 1.959963984540054  # cuantil 0.975 de la normal estándar
TOP_PROVINCIAS = 10
TOP_DISTRITOS = 10
MIN_PERSONAS_DISTRITO = 500
ESCENARIOS_RECUPERACION = (0.10, 0.20, 0.30)


# --------------------------------------------------------------- estadística

def ic_riesgo_relativo(a, n1, c, n2):
    """RR = (a/n1)/(c/n2) con IC95 por el método logarítmico (Katz)."""
    rr = (a / n1) / (c / n2)
    error = math.sqrt(1 / a - 1 / n1 + 1 / c - 1 / n2)
    return rr, rr * math.exp(-Z95 * error), rr * math.exp(Z95 * error)


def ic_diferencia(a, n1, c, n2):
    """Diferencia de proporciones p1 − p2 con IC95 de Wald (en proporción)."""
    p1, p2 = a / n1, c / n2
    error = math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2)
    return p1 - p2, p1 - p2 - Z95 * error, p1 - p2 + Z95 * error


def ic_wilson(exitos, n):
    """IC95 de Wilson para una proporción (adecuado con n pequeño)."""
    p = exitos / n
    denominador = 1 + Z95 ** 2 / n
    centro = (p + Z95 ** 2 / (2 * n)) / denominador
    margen = Z95 * math.sqrt(p * (1 - p) / n + Z95 ** 2 / (4 * n * n)) / denominador
    return centro - margen, centro + margen


# ------------------------------------------------------------------ formato

def miles(valor):
    """Entero con espacio como separador de miles (30 654 524)."""
    return f"{int(round(valor)):,}".replace(",", " ")


def decimal(valor, cifras=2):
    """Número con coma decimal (1,40)."""
    return f"{valor:.{cifras}f}".replace(".", ",")


def porcentaje(proporcion, cifras=2):
    """Proporción como porcentaje con coma decimal (8,69 %)."""
    return decimal(proporcion * 100, cifras) + " %"


# ------------------------------------------------------------------- cálculo

def cargar(carpeta):
    """Lee resumen.json y territorios.json."""
    with open(carpeta / "resumen.json", encoding="utf-8") as archivo:
        resumen = json.load(archivo)
    with open(carpeta / "territorios.json", encoding="utf-8") as archivo:
        territorios = json.load(archivo)
    return resumen, territorios


def provincias_y_distritos(territorios):
    """Aplana el árbol en listas de provincias y distritos con su departamento."""
    provincias, distritos = [], []
    for departamento in territorios["departamentos"]:
        for provincia in departamento["provincias"]:
            fila = {k: v for k, v in provincia.items() if k != "distritos"}
            fila["departamento"] = departamento["etiqueta"]
            fila["sin_censo"] = bool(provincia.get("sin_censo"))
            provincias.append(fila)
            for distrito in provincia["distritos"]:
                fila_distrito = dict(distrito)
                fila_distrito["departamento"] = departamento["etiqueta"]
                fila_distrito["provincia"] = provincia["etiqueta"]
                distritos.append(fila_distrito)
    return provincias, distritos


def tasa_exacta(fila):
    """Tasa con los conteos exactos (las del JSON vienen redondeadas)."""
    return fila["desertores"] / fila["personas"]


def cargar_metricas(ruta):
    """Lee las métricas de la mitad de prueba de reports/go/completo_metricas.json."""
    with open(ruta, encoding="utf-8") as archivo:
        return json.load(archivo)["metricas_prueba"]


def calcular(resumen, territorios, metricas_prueba=None):
    """Calcula todas las cifras del informe y comprueba que cuadren con los JSON."""
    rural, urbana = resumen["rural"], resumen["urbana"]
    rr, rr_bajo, rr_alto = ic_riesgo_relativo(rural["desertores"], rural["personas"],
                                              urbana["desertores"], urbana["personas"])
    dif, dif_bajo, dif_alto = ic_diferencia(rural["desertores"], rural["personas"],
                                            urbana["desertores"], urbana["personas"])
    # Cuadre con lo publicado en resumen.json (redondeado).
    comprobaciones = {
        "personas_suman": rural["personas"] + urbana["personas"] == resumen["personas"] == territorios["personas"],
        "desertores_suman": rural["desertores"] + urbana["desertores"] == resumen["desertores"] == territorios["desertores"],
        "rr_coincide_resumen": round(rr, 2) == resumen["riesgo_relativo"],
        "dif_pp_coincide_resumen": round(dif * 100, 2) == resumen["diferencia_pp"],
        "ic95_pp_coincide_resumen": [round(dif_bajo * 100, 2), round(dif_alto * 100, 2)] == resumen["ic95_pp"],
        "fabricantes_suman": sum(f["personas"] for f in resumen["por_fabricante"]) == resumen["personas"],
    }

    general = {
        "personas": resumen["personas"],
        "desertores": resumen["desertores"],
        "tasa": resumen["desertores"] / resumen["personas"],
        "rural": {**rural, "tasa_exacta": rural["desertores"] / rural["personas"]},
        "urbana": {**urbana, "tasa_exacta": urbana["desertores"] / urbana["personas"]},
        "riesgo_relativo": rr, "rr_ic95": [rr_bajo, rr_alto],
        "diferencia_pp": dif * 100, "diferencia_ic95_pp": [dif_bajo * 100, dif_alto * 100],
        "desertores_rurales_por_encima_de_tasa_urbana":
            rural["desertores"] - urbana["desertores"] / urbana["personas"] * rural["personas"],
    }

    edad = []
    for grupo in resumen["por_edad_zona"]:
        edad.append({**grupo, "personas_total": grupo["personas_urbana"] + grupo["personas_rural"]})
    adultos = [g for g in edad if g["grupo"] not in ("0-4", "5-11")]
    mayor_razon = max(adultos, key=lambda g: g["razon"])

    fabricantes = []
    for fabricante in resumen["por_fabricante"]:
        desertores_aprox = fabricante["tasa"] * fabricante["personas"]
        fila = {**fabricante, "desertores_aprox": desertores_aprox,
                "participacion_personas": fabricante["personas"] / resumen["personas"]}
        if fabricante["personas"] < 10000:
            bajo, alto = ic_wilson(round(desertores_aprox), fabricante["personas"])
            fila["ic95_wilson"] = [bajo, alto]
        fabricantes.append(fila)

    provincias, distritos = provincias_y_distritos(territorios)
    rurales = sorted((p for p in provincias if p["zona_rural"]),
                     key=lambda p: (-p["desertores"], p["departamento"], p["etiqueta"]))
    top_provincias = rurales[:TOP_PROVINCIAS]
    distritos_grandes = [d for d in distritos if d["personas"] >= MIN_PERSONAS_DISTRITO]
    top_distritos = sorted(distritos_grandes, key=lambda d: (-tasa_exacta(d), d["departamento"], d["etiqueta"]))[:TOP_DISTRITOS]

    por_departamento = []
    for departamento in territorios["departamentos"]:
        propios = [d for d in distritos_grandes if d["departamento"] == departamento["etiqueta"]]
        rurales_dep = [p for p in rurales if p["departamento"] == departamento["etiqueta"]]
        mejor_distrito = max(propios, key=lambda d: (tasa_exacta(d), d["personas"])) if propios else None
        mejor_rural = rurales_dep[0] if rurales_dep else None
        por_departamento.append({
            "departamento": departamento["etiqueta"],
            "personas": departamento["personas"], "desertores": departamento["desertores"],
            "tasa": tasa_exacta(departamento),
            "provincia_rural_top": mejor_rural and {k: mejor_rural[k] for k in ("etiqueta", "personas", "desertores", "tasa", "pct_rural")},
            "distrito_top_tasa": mejor_distrito and {k: mejor_distrito[k] for k in ("etiqueta", "provincia", "personas", "desertores", "tasa")},
        })
    por_departamento.sort(key=lambda d: -d["desertores"])

    madre_de_dios = next(d for d in territorios["departamentos"] if d["nombre"] == "MADRE DE DIOS")
    sin_censo = {
        "departamento": madre_de_dios["etiqueta"],
        "personas": madre_de_dios["personas"], "desertores": madre_de_dios["desertores"],
        "tasa": tasa_exacta(madre_de_dios),
        "veces_promedio_nacional": tasa_exacta(madre_de_dios) / general["tasa"],
        "provincias": [{k: p[k] for k in ("etiqueta", "personas", "desertores", "tasa")}
                       for p in provincias if p["sin_censo"]],
    }

    desertores_top = sum(p["desertores"] for p in top_provincias)
    desertores_rurales = sum(p["desertores"] for p in rurales)
    escenarios = []
    for fraccion in ESCENARIOS_RECUPERACION:
        escenarios.append({
            "supuesto_recuperacion": fraccion,
            "recuperados_top_provincias": desertores_top * fraccion,
            "recuperados_todas_rurales": desertores_rurales * fraccion,
            "tasa_rural_resultante": (rural["desertores"] - desertores_top * fraccion) / rural["personas"],
        })

    return {
        "fuente": ["internal/impacto/datos/resumen.json", "internal/impacto/datos/territorios.json"],
        "comprobaciones": comprobaciones,
        "general": general,
        "por_edad_zona": edad,
        "mayor_razon_rural_urbana_12_mas": mayor_razon,
        "por_fabricante": fabricantes,
        "modelo_referencia": {**resumen["modelo_referencia"],
                              "precision_prueba": metricas_prueba and metricas_prueba["precision"]},
        "por_trimestre": resumen["por_trimestre"],
        "provincias_rurales": {"total": len(rurales), "desertores": desertores_rurales,
                               "personas": sum(p["personas"] for p in rurales)},
        "top_provincias_rurales": [{k: p[k] for k in ("departamento", "etiqueta", "personas", "desertores", "tasa", "pct_rural")} for p in top_provincias],
        "top_distritos_tasa": [{k: d[k] for k in ("departamento", "provincia", "etiqueta", "personas", "desertores", "tasa")} for d in top_distritos],
        "min_personas_distrito": MIN_PERSONAS_DISTRITO,
        "por_departamento": por_departamento,
        "sin_censo": sin_censo,
        "escenarios": {
            "aviso": "Supuestos ilustrativos, no resultados medidos: fracción fija de desertores que una campaña lograría vacunar.",
            "formula": "recuperados = fracción × Σ desertores (provincias priorizadas)",
            "provincias_priorizadas": len(top_provincias),
            "desertores_provincias_priorizadas": desertores_top,
            "filas": escenarios,
        },
    }


# ------------------------------------------------------------ bloques del doc

def tabla(cabecera, filas):
    """Tabla Markdown sencilla."""
    lineas = ["| " + " | ".join(cabecera) + " |", "|" + "|".join("---" for _ in cabecera) + "|"]
    lineas += ["| " + " | ".join(str(c) for c in fila) + " |" for fila in filas]
    return "\n".join(lineas)


def bloques(resultados):
    """Genera el texto de cada bloque marcado del documento."""
    g = resultados["general"]
    rural, urbana = g["rural"], g["urbana"]
    salida = {}
    salida["cifras_generales"] = tabla(
        ["Indicador", "Valor"],
        [
            ["Personas con 1.ª dosis y ventana de 90 días", miles(g["personas"])],
            ["Desertores (sin 2.ª dosis)", miles(g["desertores"])],
            ["Tasa nacional de deserción", porcentaje(g["tasa"])],
            ["Tasa en provincias rurales", f"{porcentaje(rural['tasa_exacta'])} ({miles(rural['desertores'])} de {miles(rural['personas'])})"],
            ["Tasa en provincias urbanas", f"{porcentaje(urbana['tasa_exacta'])} ({miles(urbana['desertores'])} de {miles(urbana['personas'])})"],
            ["Riesgo relativo rural/urbano (IC 95 %)", f"{decimal(g['riesgo_relativo'], 3)} ({decimal(g['rr_ic95'][0], 3)} – {decimal(g['rr_ic95'][1], 3)})"],
            ["Diferencia rural − urbana (IC 95 %)", f"{decimal(g['diferencia_pp'])} pp ({decimal(g['diferencia_ic95_pp'][0])} – {decimal(g['diferencia_ic95_pp'][1])} pp)"],
            ["Desertores rurales por encima de lo esperado con la tasa urbana", miles(g["desertores_rurales_por_encima_de_tasa_urbana"])],
        ],
    )
    salida["edad_zona"] = tabla(
        ["Grupo de edad", "Personas urbanas", "Tasa urbana", "Personas rurales", "Tasa rural", "Razón rural/urbana"],
        [[e["grupo"], miles(e["personas_urbana"]), porcentaje(e["tasa_urbana"], 1), miles(e["personas_rural"]),
          porcentaje(e["tasa_rural"], 1), decimal(e["razon"])] for e in resultados["por_edad_zona"]],
    )
    filas_fab = []
    for f in resultados["por_fabricante"]:
        nota = ""
        if "ic95_wilson" in f:
            nota = f"IC 95 % de Wilson {porcentaje(f['ic95_wilson'][0], 1)} – {porcentaje(f['ic95_wilson'][1], 1)}; muestra muy pequeña"
        elif f["fabricante"] == "DESCONOCIDO":
            nota = "registro sin fabricante: mezcla de causas, no es una vacuna"
        nombre_fab = {"ASTRAZENECA": "AstraZeneca"}.get(f["fabricante"], f["fabricante"].capitalize())
        filas_fab.append([nombre_fab, miles(f["personas"]), porcentaje(f["participacion_personas"], 1),
                          porcentaje(f["tasa"], 1), nota])
    salida["fabricante"] = tabla(["Fabricante (1.ª dosis)", "Personas", "% del total", "Tasa", "Cautela"], filas_fab)
    salida["top_provincias"] = tabla(
        ["#", "Departamento", "Provincia rural", "Personas", "Desertores por recuperar", "Tasa", "% rural (Censo 2017)"],
        [[i + 1, p["departamento"], p["etiqueta"], miles(p["personas"]), miles(p["desertores"]), porcentaje(p["tasa"]),
          porcentaje(p["pct_rural"], 1)] for i, p in enumerate(resultados["top_provincias_rurales"])],
    )
    salida["top_distritos"] = tabla(
        ["#", "Departamento", "Provincia", "Distrito", "Personas", "Desertores", "Tasa"],
        [[i + 1, d["departamento"], d["provincia"], d["etiqueta"], miles(d["personas"]), miles(d["desertores"]),
          porcentaje(d["tasa"])] for i, d in enumerate(resultados["top_distritos_tasa"])],
    )
    filas_dep = []
    for d in resultados["por_departamento"]:
        prov = d["provincia_rural_top"]
        dist = d["distrito_top_tasa"]
        filas_dep.append([
            d["departamento"], miles(d["desertores"]), porcentaje(d["tasa"]),
            f"{prov['etiqueta']} ({miles(prov['desertores'])})" if prov else "— (sin provincias rurales)",
            f"{dist['etiqueta']}, {dist['provincia']} ({porcentaje(dist['tasa'])}, {miles(dist['personas'])} personas)" if dist else "—",
        ])
    salida["por_departamento"] = tabla(
        ["Departamento", "Desertores", "Tasa", "Provincia rural con más desertores", f"Distrito con mayor tasa (≥ {miles(resultados['min_personas_distrito'])} personas)"],
        filas_dep,
    )
    sc = resultados["sin_censo"]
    salida["sin_censo"] = tabla(
        ["Provincia de Madre de Dios", "Personas", "Desertores", "Tasa"],
        [[p["etiqueta"], miles(p["personas"]), miles(p["desertores"]), porcentaje(p["tasa"])] for p in sc["provincias"]]
        + [["**Total departamento**", miles(sc["personas"]), miles(sc["desertores"]),
            f"{porcentaje(sc['tasa'])} ({decimal(sc['veces_promedio_nacional'])} veces la tasa nacional)"]],
    )
    salida["trimestre"] = tabla(
        ["Trimestre de la 1.ª dosis", "Personas", "Tasa"],
        [[t["trimestre"], miles(t["personas"]), porcentaje(t["tasa"], 1)] for t in resultados["por_trimestre"]],
    )
    esc = resultados["escenarios"]
    pr = resultados["provincias_rurales"]
    salida["escenarios"] = (
        f"Base: las {esc['provincias_priorizadas']} provincias rurales priorizadas suman "
        f"**{miles(esc['desertores_provincias_priorizadas'])}** desertores; las {pr['total']} provincias rurales, "
        f"**{miles(pr['desertores'])}**.\n\n"
        + tabla(
            ["Supuesto (no medido): la campaña recupera", f"Personas recuperadas en las {esc['provincias_priorizadas']} priorizadas",
             f"Personas recuperadas en las {pr['total']} rurales", "Tasa rural resultante (solo priorizadas)"],
            [[porcentaje(f["supuesto_recuperacion"], 0), miles(f["recuperados_top_provincias"]),
              miles(f["recuperados_todas_rurales"]), porcentaje(f["tasa_rural_resultante"])] for f in esc["filas"]],
        )
    )
    return salida


PATRON_BLOQUE = re.compile(r"<!-- inicio:(\w+) -->\n(.*?)\n<!-- fin:\1 -->", re.S)
# Cifras del texto que deben salir de los bloques: con separador de miles o coma decimal.
PATRON_CIFRA = re.compile(r"\d{1,3}(?: \d{3})+(?:,\d+)?|\d+,\d+")


def actualizar_documento(ruta, generados):
    """Reemplaza el contenido de cada bloque marcado por el generado."""
    texto = ruta.read_text(encoding="utf-8")
    faltan = [nombre for nombre in generados if f"<!-- inicio:{nombre} -->" not in texto]
    if faltan:
        raise SystemExit(f"El documento no tiene los bloques: {', '.join(faltan)}")
    nuevo = PATRON_BLOQUE.sub(lambda m: f"<!-- inicio:{m.group(1)} -->\n{generados[m.group(1)]}\n<!-- fin:{m.group(1)} -->"
                              if m.group(1) in generados else m.group(0), texto)
    ruta.write_text(nuevo, encoding="utf-8", newline="\n")


def verificar_documento(ruta, generados, resultados):
    """Devuelve la lista de diferencias entre el documento y lo generado."""
    texto = ruta.read_text(encoding="utf-8")
    problemas = []
    encontrados = {m.group(1): m.group(2) for m in PATRON_BLOQUE.finditer(texto)}
    for nombre, contenido in generados.items():
        if nombre not in encontrados:
            problemas.append(f"falta el bloque {nombre}")
        elif encontrados[nombre] != contenido:
            problemas.append(f"el bloque {nombre} no coincide con los datos actuales")
    fuera = PATRON_BLOQUE.sub("", texto)
    # Cifras válidas: las de los bloques y las del JSON de resultados formateadas.
    referencia = "\n".join(generados.values()) + "\n" + cifras_resultados(resultados)
    for cifra in sorted(set(PATRON_CIFRA.findall(fuera))):
        if cifra not in referencia:
            problemas.append(f"la cifra {cifra!r} del texto no sale de los datos")
    return problemas


def cifras_resultados(resultados):
    """Formatos admitidos en el texto para valores sueltos del modelo de referencia."""
    modelo = resultados["modelo_referencia"]
    valores = [decimal(modelo["auc"], 3), decimal(modelo["sensibilidad"], 3), decimal(modelo["umbral"], 2)]
    if modelo.get("precision_prueba") is not None:
        valores.append(decimal(modelo["precision_prueba"], 2))
    return " ".join(valores)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--datos", default="internal/impacto/datos", help="carpeta con resumen.json y territorios.json")
    parser.add_argument("--metricas", default="reports/go/completo_metricas.json", help="métricas del modelo de referencia")
    parser.add_argument("--salida", default="reports/tb2/impacto_resultados.json", help="JSON de resultados")
    parser.add_argument("--doc", default="docs/respuesta_impacto_social.md", help="documento con bloques marcados")
    parser.add_argument("--actualizar-doc", action="store_true", help="reescribe los bloques del documento")
    parser.add_argument("--verificar-doc", action="store_true", help="falla si el documento no cuadra con los datos")
    args = parser.parse_args()

    resumen, territorios = cargar(Path(args.datos))
    resultados = calcular(resumen, territorios, cargar_metricas(args.metricas))
    fallidas = [nombre for nombre, ok in resultados["comprobaciones"].items() if not ok]
    if fallidas:
        print("Error: no cuadran con los JSON de datos:", ", ".join(fallidas))
        return 1

    salida = Path(args.salida)
    salida.parent.mkdir(parents=True, exist_ok=True)
    salida.write_text(json.dumps(resultados, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"Resultados guardados en {salida}")

    generados = bloques(resultados)
    if args.actualizar_doc:
        actualizar_documento(Path(args.doc), generados)
        print(f"Bloques actualizados en {args.doc}")
    if args.verificar_doc:
        problemas = verificar_documento(Path(args.doc), generados, resultados)
        for problema in problemas:
            print("FALLA:", problema)
        if problemas:
            return 1
        print(f"{args.doc}: {len(generados)} bloques y todas las cifras del texto cuadran con los datos")
    return 0


if __name__ == "__main__":
    sys.exit(main())
