# Respuesta a la pregunta de impacto social (TB2, issue #55)

> **Pregunta.** ¿Qué grupos y zonas tienen mayor probabilidad de no volver por su
> segunda dosis, dónde conviene enviar brigadas primero y cuántas personas se
> podrían recuperar?

Todas las cifras de este documento salen de los agregados versionados
`internal/impacto/datos/resumen.json` y `internal/impacto/datos/territorios.json`
(población completa con ventana de observación de 90 días; ver
[datos_impacto.md](datos_impacto.md)) y se calculan con un script reproducible:

```bash
python src/analisis_impacto.py --actualizar-doc   # recalcula y reescribe las tablas marcadas
python src/analisis_impacto.py --verificar-doc    # falla si alguna tabla o cifra del texto no cuadra
```

El script guarda todos los valores en `reports/tb2/impacto_resultados.json`. Las
tablas entre marcadores `<!-- inicio:… -->` / `<!-- fin:… -->` las escribe el
script; `--verificar-doc` comprueba además que cada cifra del texto (con
separador de miles o coma decimal) aparezca en esas tablas. Antes de escribir
nada, el script comprueba que los totales cuadren entre los dos JSON y que el
riesgo relativo, la diferencia y su IC 95 % recalculados coincidan con los
publicados en `resumen.json`.

Definición: **desertor** es quien recibió la 1.ª dosis y no recibió la 2.ª
dentro de lo observado (con al menos 90 días de observación hasta la fecha de
corte, 2025-11-30). La **tasa** es desertores / personas.

## 1. Panorama general y brecha rural/urbana

<!-- inicio:cifras_generales -->
| Indicador | Valor |
|---|---|
| Personas con 1.ª dosis y ventana de 90 días | 30 654 524 |
| Desertores (sin 2.ª dosis) | 2 020 252 |
| Tasa nacional de deserción | 6,59 % |
| Tasa en provincias rurales | 8,69 % (413 367 de 4 756 338) |
| Tasa en provincias urbanas | 6,20 % (1 606 885 de 25 898 186) |
| Riesgo relativo rural/urbano (IC 95 %) | 1,401 (1,396 – 1,405) |
| Diferencia rural − urbana (IC 95 %) | 2,49 pp (2,46 – 2,51 pp) |
| Desertores rurales por encima de lo esperado con la tasa urbana | 118 254 |
<!-- fin:cifras_generales -->

- Una persona que vive en una **provincia rural** (más del 50 % de población
  rural según el Censo 2017) tiene un riesgo de no volver por su 2.ª dosis
  **1,401 veces** el de una persona en provincia urbana: 8,69 % frente a
  6,20 %. Con más de 30 millones de personas el intervalo de confianza es muy
  estrecho (1,396 – 1,405): la brecha no es ruido de muestreo.
- Si las provincias rurales tuvieran la tasa urbana habría **118 254**
  desertores rurales menos. Esa es la magnitud de la brecha atribuible a la
  zona (sin ajustar por edad, fabricante ni fecha).
- Método: RR con IC 95 % logarítmico (Katz) y diferencia de proporciones con IC
  de Wald, ambos sobre los conteos exactos.

### Por edad y zona

<!-- inicio:edad_zona -->
| Grupo de edad | Personas urbanas | Tasa urbana | Personas rurales | Tasa rural | Razón rural/urbana |
|---|---|---|---|---|---|
| 0-4 | 404 303 | 57,3 % | 130 882 | 50,5 % | 0,88 |
| 5-11 | 3 029 133 | 17,0 % | 594 314 | 17,9 % | 1,05 |
| 12-17 | 2 804 241 | 6,4 % | 615 443 | 9,6 % | 1,50 |
| 18-29 | 5 663 338 | 4,6 % | 970 606 | 6,7 % | 1,45 |
| 30-39 | 4 333 769 | 3,9 % | 733 701 | 5,7 % | 1,46 |
| 40-49 | 3 605 442 | 3,0 % | 602 995 | 5,0 % | 1,69 |
| 50-59 | 2 710 087 | 2,4 % | 463 591 | 4,5 % | 1,88 |
| 60-69 | 1 832 666 | 2,1 % | 325 691 | 3,9 % | 1,86 |
| 70+ | 1 515 207 | 2,6 % | 319 115 | 3,6 % | 1,40 |
<!-- fin:edad_zona -->

- **Las tasas más altas son de los niños**: 0-4 años (57,3 % urbano y 50,5 %
  rural) y 5-11 años (17,0 % y 17,9 %). Su vacunación empezó tarde y en
  cohortes en las que la deserción general ya era alta (ver «Por fecha de 1.ª
  dosis»), así que parte de esa tasa es efecto de la fecha y no solo de la edad.
  En 0-4 la zona rural incluso tiene menos deserción (razón 0,88).
- **Desde los 12 años la zona rural siempre está peor**, y la brecha es mayor
  en adultos: la razón rural/urbana es 1,50 en 12-17, 1,45 y 1,46 entre 18 y
  39 años, 1,69 en 40-49, **1,88 en 50-59** y 1,86 en 60-69. En adultos de 40 a
  69 años de provincias rurales la deserción se acerca al doble de la urbana:
  es el grupo donde una brigada rural cambia más la situación relativa.
- En números absolutos, el grupo rural con más personas es 18-29 (970 606, con
  6,7 %).

### Por fabricante de la 1.ª dosis

<!-- inicio:fabricante -->
| Fabricante (1.ª dosis) | Personas | % del total | Tasa | Cautela |
|---|---|---|---|---|
| Pfizer | 11 528 498 | 37,6 % | 3,0 % |  |
| Sinopharm | 8 977 154 | 29,3 % | 2,3 % |  |
| AstraZeneca | 1 417 354 | 4,6 % | 2,0 % |  |
| Moderna | 632 | 0,0 % | 82,1 % | IC 95 % de Wilson 78,9 % – 84,9 %; muestra muy pequeña |
| Desconocido | 8 730 886 | 28,5 % | 16,4 % | registro sin fabricante: mezcla de causas, no es una vacuna |
<!-- fin:fabricante -->

- Entre fabricantes conocidos la deserción es baja y parecida: 3,0 % (Pfizer),
  2,3 % (Sinopharm) y 2,0 % (AstraZeneca).
- **«Desconocido» no es una vacuna**: son registros sin fabricante (28,5 % de
  las personas) con una tasa de 16,4 %. Que falte el dato puede deberse a la
  calidad del registro en el establecimiento, a cargas tardías o a cohortes
  concretas, y todo eso está mezclado. No debe leerse como «una vacuna con más
  abandono»; sí sirve como alerta de registros incompletos.
- **Moderna como 1.ª dosis solo tiene 632 personas**: su 82,1 % (IC 95 % de
  Wilson 78,9 % – 84,9 %) es una cifra precisa para ese grupo pequeño, pero no
  es comparable con las demás. Moderna se usó sobre todo como refuerzo y quien
  la recibió como 1.ª dosis se vacunó tarde, cuando la deserción ya era alta.
  Las tasas por fabricante del resumen vienen redondeadas a 3 decimales, así
  que los desertores por fabricante son aproximados.

### Por fecha de 1.ª dosis

<!-- inicio:trimestre -->
| Trimestre de la 1.ª dosis | Personas | Tasa |
|---|---|---|
| 2020T3 | 189 | 0,0 % |
| 2020T4 | 1 362 | 12,3 % |
| 2021T1 | 666 487 | 0,5 % |
| 2021T2 | 3 873 210 | 0,9 % |
| 2021T3 | 11 996 024 | 1,2 % |
| 2021T4 | 8 289 020 | 5,4 % |
| 2022T1 | 4 022 372 | 12,5 % |
| 2022T2 | 704 744 | 33,7 % |
| 2022T3 | 329 860 | 54,1 % |
| 2022T4 | 340 168 | 45,4 % |
| 2023T1 | 185 328 | 59,0 % |
| 2023T2 | 84 658 | 83,9 % |
| 2023T3 | 31 683 | 77,0 % |
| 2023T4 | 40 979 | 81,3 % |
| 2024T1 | 58 896 | 90,7 % |
| 2024T2 | 7 291 | 91,9 % |
| 2024T3 | 10 179 | 96,2 % |
| 2024T4 | 1 371 | 96,4 % |
| 2025T1 | 1 050 | 91,5 % |
| 2025T2 | 5 066 | 93,8 % |
| 2025T3 | 4 587 | 92,4 % |
<!-- fin:trimestre -->

La fecha de la 1.ª dosis es el factor más fuerte. Quien empezó en 2021T3 (la
cohorte más grande) abandonó un 1,2 %; desde 2022T2 la tasa pasa del 33,7 % y,
desde 2023T2, ningún trimestre baja del 77,0 %. Las fechas de 2020 son anteriores al
inicio de la campaña (2021-02-09) y deben tratarse como errores de registro.
Por eso el modelo incluye `dias_desde_inicio`, `mes_sin` y `mes_cos`, y por eso
en el informe se revisó la fuga de cohorte (`-sin-columnas dias_desde_inicio,mes_sin,mes_cos`).

## 2. ¿Dónde enviar brigadas primero?

El criterio operativo del sistema es **personas por recuperar** (=
desertores, que es lo mismo que personas × tasa): una brigada rinde más donde
hay más personas que volver a buscar, no solo donde la tasa es más alta. La
tasa sirve como segundo criterio, para detectar focos pequeños pero graves.

### Top 10 de provincias rurales por desertores por recuperar

<!-- inicio:top_provincias -->
| # | Departamento | Provincia rural | Personas | Desertores por recuperar | Tasa | % rural (Censo 2017) |
|---|---|---|---|---|---|---|
| 1 | Junín | Satipo | 161 210 | 18 360 | 11,39 % | 66,2 % |
| 2 | Cusco | La Convención | 176 583 | 16 032 | 9,08 % | 61,3 % |
| 3 | La Libertad | Sánchez Carrión | 144 763 | 14 220 | 9,82 % | 66,5 % |
| 4 | Loreto | Loreto | 60 178 | 13 164 | 21,88 % | 62,6 % |
| 5 | Apurímac | Andahuaylas | 150 170 | 12 879 | 8,58 % | 51,4 % |
| 6 | Cajamarca | Chota | 136 761 | 9 859 | 7,21 % | 78,7 % |
| 7 | Piura | Ayabaca | 98 049 | 9 511 | 9,70 % | 87,5 % |
| 8 | Cajamarca | San Ignacio | 125 395 | 9 415 | 7,51 % | 80,2 % |
| 9 | Loreto | Mariscal Ramón Castilla | 48 584 | 9 178 | 18,89 % | 64,1 % |
| 10 | Puno | Azángaro | 75 663 | 9 055 | 11,97 % | 69,6 % |
<!-- fin:top_provincias -->

Satipo (18 360), La Convención (16 032) y Sánchez Carrión (14 220) encabezan
la lista por volumen. **Loreto** (provincia) combina volumen y tasa: 13 164
desertores con 21,88 %, más de tres veces la tasa nacional; Mariscal Ramón
Castilla (18,89 %) casi la triplica. Estas 10 provincias reúnen 121 673 de los 413 367
desertores de las 110 provincias rurales. En la pantalla de Prioridades todas
tienen prioridad **alta** (`UmbralPrioridadAlta = 7000` desertores en
`internal/impacto/consultas.go`).

### Top 10 de distritos por tasa (al menos 500 personas)

<!-- inicio:top_distritos -->
| # | Departamento | Provincia | Distrito | Personas | Desertores | Tasa |
|---|---|---|---|---|---|---|
| 1 | Cusco | Quispicanchi | Ccarhuayo | 619 | 289 | 46,69 % |
| 2 | Loreto | Alto Amazonas | Balsapuerto | 11 590 | 4 715 | 40,68 % |
| 3 | Loreto | Datem del Marañón | Cahuapanas | 1 861 | 750 | 40,30 % |
| 4 | Loreto | Putumayo | Teniente Manuel Clavero | 1 833 | 692 | 37,75 % |
| 5 | Puno | San Román | San Miguel | 4 422 | 1 650 | 37,31 % |
| 6 | Loreto | Loreto | Tigre | 4 944 | 1 835 | 37,12 % |
| 7 | Puno | San Román | Caracoto | 919 | 303 | 32,97 % |
| 8 | Arequipa | Arequipa | Yura | 3 316 | 1 091 | 32,90 % |
| 9 | Cusco | Cusco | Saylla | 932 | 303 | 32,51 % |
| 10 | Ucayali | Atalaya | Yurua | 1 315 | 417 | 31,71 % |
<!-- fin:top_distritos -->

El mínimo de 500 personas evita distritos diminutos con tasas extremas por azar.
Loreto aparece 4 veces en el top 10 de distritos. **Balsapuerto** (Alto
Amazonas) es el foco más claro: 40,68 % con 11 590 personas, es decir 4 715
desertores en un solo distrito. Ccarhuayo tiene la tasa más alta (46,69 %),
pero con 619 personas son 289 desertores: es grave, pero una brigada recupera
menos personas que en Balsapuerto.

### Resumen por departamento

Para cada departamento (ordenados por desertores): la provincia rural con más
desertores y el distrito con mayor tasa entre los de al menos 500 personas.

<!-- inicio:por_departamento -->
| Departamento | Desertores | Tasa | Provincia rural con más desertores | Distrito con mayor tasa (≥ 500 personas) |
|---|---|---|---|---|
| Lima | 597 706 | 5,59 % | Huarochirí (7 379) | Santa Rosa, Lima (17,06 %, 4 643 personas) |
| Loreto | 116 128 | 12,88 % | Loreto (13 164) | Balsapuerto, Alto Amazonas (40,68 %, 11 590 personas) |
| Piura | 108 979 | 5,86 % | Ayabaca (9 511) | Pacaipampa, Ayabaca (17,72 %, 11 860 personas) |
| La Libertad | 108 507 | 5,85 % | Sánchez Carrión (14 220) | Huaranchal, Otuzco (16,10 %, 3 448 personas) |
| Puno | 103 340 | 10,26 % | Azángaro (9 055) | San Miguel, San Román (37,31 %, 4 422 personas) |
| Cusco | 95 902 | 7,89 % | La Convención (16 032) | Ccarhuayo, Quispicanchi (46,69 %, 619 personas) |
| Cajamarca | 92 190 | 7,02 % | Chota (9 859) | Chumuch, Celendín (18,64 %, 2 006 personas) |
| Arequipa | 82 943 | 6,09 % | Condesuyos (1 357) | Yura, Arequipa (32,90 %, 3 316 personas) |
| Lambayeque | 75 879 | 6,22 % | — (sin provincias rurales) | Santa Rosa, Chiclayo (30,33 %, 1 342 personas) |
| Junín | 75 357 | 6,06 % | Satipo (18 360) | Río Tambo, Satipo (18,67 %, 17 592 personas) |
| San Martín | 62 328 | 8,02 % | Picota (3 255) | Elias Soplin Vargas, Rioja (18,98 %, 8 722 personas) |
| Huánuco | 61 719 | 8,67 % | Pachitea (6 187) | Molino, Pachitea (20,48 %, 9 401 personas) |
| Ucayali | 60 540 | 11,57 % | Atalaya (8 281) | Yurua, Atalaya (31,71 %, 1 315 personas) |
| Áncash | 52 873 | 4,59 % | Yungay (3 413) | Quillo, Yungay (16,18 %, 9 557 personas) |
| Ayacucho | 52 081 | 9,02 % | La Mar (6 353) | Acocro, Huamanga (19,93 %, 3 633 personas) |
| Ica | 49 869 | 5,28 % | — (sin provincias rurales) | Paracas, Pisco (7,78 %, 8 300 personas) |
| Callao | 47 248 | 4,45 % | — (sin provincias rurales) | La Punta, Callao (8,76 %, 1 244 personas) |
| Apurímac | 30 820 | 7,16 % | Andahuaylas (12 879) | Los Chankas, Chincheros (14,49 %, 1 201 personas) |
| Huancavelica | 28 463 | 8,78 % | Tayacaja (7 259) | Pichos, Tayacaja (27,66 %, 1 916 personas) |
| Amazonas | 28 449 | 8,15 % | Condorcanqui (6 383) | Río Santiago, Condorcanqui (26,48 %, 5 110 personas) |
| Madre de Dios | 23 746 | 14,61 % | — (sin provincias rurales) | Laberinto, Tambopata (26,60 %, 4 004 personas) |
| Tumbes | 22 946 | 9,34 % | — (sin provincias rurales) | Aguas Verdes, Zarumilla (17,50 %, 17 479 personas) |
| Tacna | 16 692 | 5,24 % | Jorge Basadre (364) | Inclan, Tacna (21,64 %, 804 personas) |
| Pasco | 13 951 | 5,57 % | Oxapampa (7 340) | Constitucion, Oxapampa (11,26 %, 15 987 personas) |
| Moquegua | 11 596 | 7,02 % | General Sánchez Cerro (560) | Samegua, Mariscal Nieto (13,32 %, 6 811 personas) |
<!-- fin:por_departamento -->

Hay que leer la tabla con dos lentes. **Lima** concentra el mayor volumen
(597 706 desertores) con una tasa baja (5,59 %): ahí convienen campañas
urbanas y recordatorios más que brigadas rurales. Loreto (12,88 %), Puno
(10,26 %), Ucayali (11,57 %) y Madre de Dios (14,61 %) combinan tasas altas
con territorios dispersos, que es donde las brigadas tienen más sentido.

### Madre de Dios: sin dato del Censo

<!-- inicio:sin_censo -->
| Provincia de Madre de Dios | Personas | Desertores | Tasa |
|---|---|---|---|
| Manu | 21 714 | 3 222 | 14,84 % |
| Tahuamanu | 11 942 | 1 219 | 10,21 % |
| Tambopata | 128 930 | 19 305 | 14,97 % |
| **Total departamento** | 162 586 | 23 746 | 14,61 % (2,22 veces la tasa nacional) |
<!-- fin:sin_censo -->

La tabla de ruralidad del Censo 2017 no trae Madre de Dios. Sus tres
provincias usan el porcentaje rural global y quedan marcadas como **urbanas**
(`sin_censo: true`), así que **no aparecen en el ranking de provincias
rurales** aunque su tasa (14,61 %) sea 2,22 veces la nacional. Un equipo que
priorice solo con el filtro «rural» las dejaría fuera. La recomendación es
revisarlas aparte, por tasa, en la pantalla de Prioridades (nivel provincia o
distrito, sin el filtro rural).

## 3. Desertores que podrían recuperarse: escenarios supuestos

> **Esto no es un resultado medido.** Los porcentajes de recuperación son
> **supuestos** para dimensionar una campaña; ni el modelo ni los datos dicen
> cuántas personas volverían. Fórmula:
> **recuperados = fracción supuesta × Σ desertores de las provincias priorizadas**.
> La tasa rural resultante es (desertores rurales − recuperados) / personas rurales.

<!-- inicio:escenarios -->
Base: las 10 provincias rurales priorizadas suman **121 673** desertores; las 110 provincias rurales, **413 367**.

| Supuesto (no medido): la campaña recupera | Personas recuperadas en las 10 priorizadas | Personas recuperadas en las 110 rurales | Tasa rural resultante (solo priorizadas) |
|---|---|---|---|
| 10 % | 12 167 | 41 337 | 8,44 % |
| 20 % | 24 335 | 82 673 | 8,18 % |
| 30 % | 36 502 | 124 010 | 7,92 % |
<!-- fin:escenarios -->

Lectura: si una campaña en las 10 provincias priorizadas lograra vacunar al
20 % de sus desertores, serían 24 335 personas con esquema completo y la tasa
rural bajaría de 8,69 % a 8,18 %. Aun en el escenario más optimista (30 %),
la tasa rural (7,92 %) seguiría por encima de la urbana (6,20 %): cerrar la
brecha exige ir más allá de las 10 primeras provincias. Los escenarios no
consideran que parte de los desertores pudo haberse vacunado fuera del registro,
haber migrado o fallecido, ni el costo de llegar a cada distrito.

## 4. Cómo lo usa el personal de salud en el sistema

1. **Panel de impacto (`/`, analista).** Muestra la tasa nacional, la brecha
   rural/urbana con su IC, las series por edad y zona, fabricante y trimestre, y
   el top de departamentos (`GET /impacto/resumen` y `/impacto/territorios`).
   Responde «dónde está el problema» con las mismas cifras de este documento.
2. **Prioridades rurales (`/prioridades`, analista).** Lista las provincias
   rurales ordenadas por personas por recuperar y los distritos por tasa con al
   menos 500 personas, filtrables por departamento, con una prioridad alta,
   media o baja. Con esta pantalla el coordinador regional arma la ruta de
   brigadas. Para no olvidar Madre de Dios, conviene revisar también la vista
   sin el filtro rural.
3. **Simulador de riesgo (`/simulador`, analista).** Con datos legibles (edad,
   sexo, departamento/provincia/distrito, fabricante y fecha de 1.ª dosis),
   `POST /predict/persona` devuelve la probabilidad de no volver, la clase con el
   umbral del modelo, los 5 factores que más pesan y el contexto del territorio.
   Sirve para priorizar el seguimiento nominal: llamar o visitar primero a
   quienes tienen mayor probabilidad. El simulador **ordena** a las personas por
   riesgo; no es un diagnóstico ni una decisión automática.
4. **Entrenamiento y clúster (admin).** El administrador reentrena el modelo
   con nuevos cortes de datos (`POST /train`, distribuido en 2 nodos) y vigila
   el estado de los nodos; las predicciones del simulador usan siempre el modelo
   vigente.

## 5. Limitaciones

- **Fecha de corte.** Los datos llegan hasta el 2025-11-30. Las tasas describen
  lo observado hasta entonces; quien recibió su 2.ª dosis después figura como
  desertor.
- **Ventana de 90 días.** Solo se clasifica a quien tuvo al menos 90 días de
  observación desde su 1.ª dosis. Es una definición operativa: alguien que
  vuelve después de ese plazo pero antes del corte no es desertor; alguien sin
  ventana completa queda fuera de los conteos.
- **Variables que el modelo no ve.** Distancia al establecimiento, nivel
  socioeconómico, idioma, pertenencia étnica, comorbilidades, efectos adversos
  de la 1.ª dosis, desabastecimiento local o cambios de política (por ejemplo,
  esquemas que pasaron a dosis única o a refuerzo). La ruralidad es de la
  provincia (Censo 2017), no de la persona ni del distrito.
- **Sesgos posibles.** Errores de registro (fechas de 2020 previas a la
  campaña, 28,5 % de las personas sin fabricante), dosis aplicadas pero no
  registradas o registradas con otro documento (que inflan la deserción),
  migración interna y fallecimientos. La edad nula se imputa (`edad_imputada`).
  Las tasas por zona no están ajustadas por edad ni por fecha: parte de la
  brecha rural puede deberse a que la vacunación rural ocurrió más tarde.
- **Calidad del modelo.** El AUC de referencia es **0,878** en la mitad de
  **prueba** (sensibilidad 0,814 con umbral 0,48; `reports/go/completo_metricas.json`),
  nunca usada para decidir umbrales ni para la parada temprana. Con esa
  sensibilidad, de cada 100 desertores reales el modelo marca a unos 81, a
  cambio de muchos falsos positivos (precisión 0,24 en la misma mitad de prueba): sirve para ordenar y
  priorizar, no para excluir a nadie del seguimiento.
- **Sin AUC por época en la API.** El entrenamiento distribuido de `POST /train`
  registra la pérdida por época y, al terminar, una evaluación en los nodos. Cada
  nodo evalúa su fragmento y el coordinador **suma las matrices de confusión**,
  que sí se pueden agregar. El AUC no: requiere ordenar **todas** las
  probabilidades de todos los nodos juntas, y no se obtiene combinando los AUC
  parciales. Calcularlo por época obligaría a enviar al coordinador cada
  probabilidad en cada época (mucho más tráfico TCP) o a usar una aproximación
  por histogramas. Por eso la API reporta exactitud, sensibilidad, etc. de la
  matriz agregada y usa como referencia de AUC el 0,878 medido con
  `cmd/entrenar` sobre el dataset completo.
- **Escenarios.** Los porcentajes de recuperación de la sección 3 son supuestos
  ilustrativos y no un efecto estimado de una intervención.
