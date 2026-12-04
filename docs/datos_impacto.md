# Datos de impacto y codificación (`internal/impacto/datos/`)

Issue #47. Tres JSON versionados con agregados (sin datos personales) que alimentan
las secciones 3 y 4 del contrato de la API: `GET /catalogos`, `POST /predict/persona`
y `GET /impacto/*`. Otro issue los embebe en la API con `go:embed`.

| Archivo | Tamaño aprox. | Uso |
|---|---|---|
| `codificacion.json` | 284 KiB | Armar el vector de 50 variables de una persona descrita con datos legibles. |
| `territorios.json` | 448 KiB | Deserción por departamento → provincia → distrito, con etiquetas; selectores en cascada y `/impacto/territorios`. |
| `resumen.json` | 4 KiB | Cuerpo de `GET /impacto/resumen`. |

Todos se escriben con `indent=1` (el script los compacta solo si superan ~1 MB).

## Cómo regenerarlo

Desde la raíz del repo, con los datos en `../data/` (no se versionan):

```bash
mise run data:impacto
# equivale a:
python src/exportar_impacto.py          # genera los 3 JSON y los cuadra con reports/insights_datos.json
python src/verificar_codificacion.py    # 1000 vectores aleatorios (semilla 42) + docs/ejemplos/prueba-p1.json
```

Las rutas se cambian con flags (`--cubo-distritos`, `--cubo-eda`, `--muestra`,
`--personas`, `--ruralidad`, `--scaler`, `--columnas`, `--salida`; en la verificación
`--n`, `--semilla`, `--valid-raw`). `exportar_impacto.py` termina con error si algo
no cuadra (ver «Comprobaciones»).

## De dónde sale cada cifra

### `codificacion.json`

| Campo | Fuente |
|---|---|
| `columnas` | `data/modelo/columnas.json` (orden exacto de las 50 variables). |
| `fecha_inicio_campana` = `2021-02-09` | `INICIO_CAMPANA` de `src/construir_dataset.py`. |
| `fecha_corte` = `2025-11-30` | `FECHA_MAX` de `src/limpieza_comun.py`. |
| `formulas` | Texto con las reglas de `construir_dataset.py`: `dias_desde_inicio = max(0, días desde 2021-02-09)`, `mes_sin = sin(2π·mes/12)`, `mes_cos = cos(2π·mes/12)`, grupos etarios `[desde, hasta)`, fabricante fuera de la lista → `fab_OTRO`, `edad_imputada = 0` para datos ingresados. |
| `edad.grupos` | `CORTES_EDAD`/`ETIQ_EDAD` de `construir_dataset.py` y su columna `ge_*`. |
| `fabricantes` | `FABRICANTES` + `OTRO`; `observados_con_ventana` cuenta los valores reales de `fabricante_d1` en las particiones. **Ningún** valor cae en `OTRO`: la columna `fab_OTRO` quedó siempre en 0 durante el entrenamiento. |
| `departamentos` | Columna `dep_*` (espacios → `_`: `dep_LA_LIBERTAD`, `dep_MADRE_DE_DIOS`, `dep_SAN_MARTIN`); `CALLAO` y `LIMA` son columnas distintas. `pct_rural_defecto` es el respaldo para provincias no vistas. |
| `provincias["DEP\|PROV"]` | `te_provincia`, `pct_rural_provincia`, `zona_rural`, `n_train`, `desertores_train`. |
| `distritos["DEP\|PROV\|DIST"]` | `te_distrito`, `n_train`, `desertores_train`. |
| `defecto` | `prior_te` (= tasa de deserción en train, `scaler.json`), suavizado 20, `pct_rural_global`. |

**Target encoding de inferencia.** Es el valor *no leave-one-out* que el modelo vio en
validación: `(desertores_train + 20·prior) / (n_train + 20)`. Los conteos de train se
recalculan **exactamente** leyendo `../data/personas/personas_p*.parquet` con el mismo
hash de split (`SEMILLA_HASH_SPLIT`, 80 %) que `construir_dataset.py`; el `prior`
recalculado coincide con el de `scaler.json`. Se comprueba que:

- en `muestra_legible.parquet` las filas con `train == 0` tienen un único `te_*` por
  provincia (196) y por distrito (1 871);
- el valor recalculado coincide con ese (diferencia máxima 6.6e-9 en provincia y
  1.5e-8 en distrito, por el `float32` de la muestra).

Así quedan cubiertos también los 14 distritos sin filas de validación en la muestra.
Si faltara `../data/personas`, el script usa el valor de validación donde existe y, en
el resto, estima los conteos como el 80 % de la población del cubo, marcando cada
territorio con `"aproximado": true` (con los datos actuales hay **0** aproximados).

Para un territorio que no está en las tablas: `te_* = prior`, y `pct_rural_provincia`
/ `zona_rural` toman el respaldo del departamento (`zona_rural = pct > 0.5`), igual que
en `construir_dataset.py`.

### `territorios.json`

Población completa con ventana de 90 días (`cubo_distritos.parquet`, 30 654 524
personas, 25 departamentos, 196 provincias, 1 885 distritos).

- `personas`, `desertores`, `tasa = desertores / personas` (4 decimales).
- Provincia y distrito: `zona_rural` y `pct_rural` de la provincia (Censo 2017,
  `tabla_ruralidad.csv`); no hay ruralidad por distrito.
- Departamento: `pct_rural` = proporción de **personas** en provincias rurales y
  `zona_rural = pct_rural > 0.5`.
- `etiqueta`: diccionario con los 25 departamentos (Áncash, Apurímac, Huánuco, Junín,
  San Martín…), nombres completos corregidos (Datem del Marañón, Los Baños del Inca…)
  y correcciones por palabra (Marañón, Cañete, Ferreñafe, Jaén, Sánchez Carrión…); el
  resto va en title case con `de/del/la/las/los/y` en minúscula.

### `resumen.json`

| Campo | Fuente |
|---|---|
| `personas`, `desertores`, `tasa`, `rural`, `urbana` | `cubo_distritos.parquet` agrupado por `zona_rural`. |
| `riesgo_relativo`, `diferencia_pp` | tasa rural / urbana y su diferencia en puntos porcentuales. |
| `ic95_pp` | `dif ± 1.96·√(p_r(1−p_r)/n_r + p_u(1−p_u)/n_u)` (diferencia de proporciones). |
| `modelo_referencia` | `reports/go/completo_metricas.json`, mitad de **prueba** (AUC 0.878, sensibilidad 0.814, umbral 0.48). |
| `por_edad_zona`, `por_fabricante`, `por_trimestre` | `cubo_eda.parquet` (incluye además personas por zona en `por_edad_zona`). |

## Comprobaciones

`exportar_impacto.py` falla con mensaje claro si no cuadra con
`reports/insights_datos.json`: personas (30 654 524), desertores (2 020 252), tasas
rural (0.0869) y urbana (0.0620), riesgo relativo (1.40), diferencia e IC 95 %
(2.46–2.51 pp), totales de `cubo_eda`, top 5 de distritos y top 5 de provincias
rurales. También falla si los `te_*` o la ruralidad no coinciden con la muestra.

`verificar_codificacion.py` toma 1000 personas de validación (semilla 42), recupera
sus datos crudos por UUID en `data/personas`, arma el vector **solo** con
`codificacion.json` (función `construir_vector`, implementación de referencia para la
API) y lo compara con su fila de `data/modelo/valid_raw.csv` (tolerancia 1e-4):
1000 de 1000 coinciden (y 10 000 de 10 000 con `--n 10000`). `docs/ejemplos/prueba-p1.json`
corresponde a **Cajamarca / Cutervo / Querocotillo** (provincia rural, 80.2 % rural),
mujer de 48 años, fabricante desconocido, 1.ª dosis el 2022-01-28 (día 353).

## Limitaciones

- **Madre de Dios no tiene dato del Censo** en `tabla_ruralidad.csv`: sus tres
  provincias (Manu, Tahuamanu, Tambopata) usan el `pct_rural` global (0.2068), quedan
  urbanas y se marcan con `"sin_censo": true`. Es la misma regla que usó el
  entrenamiento.
- `pct_rural` de distrito es el de su provincia.
- `fab_OTRO` nunca valió 1 en entrenamiento: su peso no está informado por datos.
- La edad ingresada se codifica con `edad_imputada = 0`.
- Las tasas se redondean a 4 decimales en `territorios.json` y a 3 en las series del
  resumen (formato del contrato); `riesgo_relativo`, `diferencia_pp` e `ic95_pp` a 2.
