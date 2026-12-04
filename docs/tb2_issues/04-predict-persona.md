🧮 [API] Predicción a partir de datos legibles (`POST /predict/persona`)
etiquetas: enhancement

## Objetivo (TB2)
Que una persona usuaria pueda consultar el riesgo con datos que entiende (edad, sexo, territorio, fabricante, fecha) en lugar de 50 valores codificados.

## Criterios de aceptación
- [ ] Recibe `{edad, sexo, departamento, provincia, distrito, fabricante, fecha_primera_dosis}` y arma el vector de 50 variables con `codificacion.json`.
- [ ] Valida los campos (territorio existente, edad 0–110, fecha dentro de la campaña) y responde 400 con un mensaje claro.
- [ ] Respuesta: probabilidad, clase, umbral, latencia, origen y las 5 variables que más aportaron (peso × valor estandarizado), con nombre legible.
- [ ] `GET /catalogos` con departamentos → provincias → distritos y fabricantes, para los selectores de la SPA.
- [ ] Latencia < 100 ms (medida con `cmd/latencia`).
- [ ] Pruebas: el vector de la persona 1 es igual a `prueba-p1.json`; errores de validación.

## Dependencias
{{02}}.
