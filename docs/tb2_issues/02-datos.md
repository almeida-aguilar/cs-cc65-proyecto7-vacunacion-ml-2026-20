📊 [Datos] Exportar tablas de codificación y de impacto territorial
etiquetas: enhancement

## Objetivo (TB2)
Generar, desde el pipeline de Python y sobre la población completa (30.6 M personas), los JSON que la API necesita para el formulario legible y para el mapa de impacto. Los datos reales no se versionan, pero estos agregados sí (no contienen datos personales).

## Criterios de aceptación
- [ ] `data/modelo/codificacion.json`: orden de columnas, `te_provincia` y `te_distrito` (con el valor por defecto para territorios no vistos), `pct_rural_provincia`, `zona_rural` por provincia, fecha de inicio de campaña, cortes de grupos etarios y lista de fabricantes.
- [ ] `data/impacto/impacto_territorios.json`: por departamento, provincia y distrito → personas, desertores, tasa, zona (rural/urbana).
- [ ] `data/impacto/impacto_resumen.json`: totales nacionales, brecha rural/urbana con IC 95 %, deserción por grupo etario y zona, por trimestre de 1.ª dosis.
- [ ] Script reproducible (`src/exportar_impacto.py`) y tarea `mise run data:impacto`.
- [ ] Prueba: el vector que arma la API para `docs/ejemplos/prueba-p1.json` coincide con el de ese archivo.

## Dependencias
Requiere los datos completos en local (quien ejecutó el pipeline de la PC3).
