🧪 [Testing] Evaluación experimental y evidencias del TB2
etiquetas: enhancement

## Objetivo (TB2)
Demostrar que el sistema funciona y que responde la pregunta de impacto social.

## Criterios de aceptación
- [ ] Pruebas de funcionalidad de cada pantalla con capturas en `docs/capturas/tb2/`.
- [ ] Latencia de `/predict` y `/predict/persona` a través de nginx con ≥ 30 peticiones (`cmd/latencia`), en `reports/tb2/`.
- [ ] `go test -race ./...` completo regenerado en `reports/tb2/race_test.txt`.
- [ ] Respuesta documentada a la pregunta de impacto: territorios y grupos prioritarios, desertores estimados que podrían recuperarse.
- [ ] (Opcional) AUC en la evaluación distribuida y tasas poblacionales con `peso_muestreo`.

## Dependencias
{{09}}.
