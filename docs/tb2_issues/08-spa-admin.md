🛠️ [SPA] Panel de administrador: entrenamiento en vivo, ejecuciones y clúster
etiquetas: enhancement

## Objetivo (TB2)
Configurar el aplicativo desde la UI y ver los resultados del clúster en tiempo real.

## Criterios de aceptación
- [ ] **Entrenamiento**: formulario de hiperparámetros (épocas, lote, tasa, peso positivo, L2, semilla) → `POST /train`; curva de pérdida que se dibuja época a época con los eventos `progreso`/`fin` del `/ws`; matriz de confusión y métricas al terminar; manejo del 409 si ya hay un entrenamiento.
- [ ] **Ejecuciones**: lista de ejecuciones y comparación de curvas de pérdida.
- [ ] **Clúster**: tarjeta por nodo (activo/caído, filas, tiempo por paso), latencia de la API (mediana y p95), goroutines, memoria, CPUs, orígenes de las predicciones y logs en vivo.
- [ ] Solo accesible con rol `admin`.

## Dependencias
{{05}}, {{06}}.
