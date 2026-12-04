🔐 [API] Autenticación JWT, roles y políticas de seguridad
etiquetas: enhancement

## Objetivo (TB2)
Cumplir el punto del enunciado "integrar el frontend con la API concentradora (configuración de políticas de seguridad de API)".

## Criterios de aceptación
- [ ] Colección `usuario` en MongoDB (usuario, hash bcrypt, rol `usuario` o `admin`); `cmd/seed` crea un admin y un usuario de prueba.
- [ ] `POST /auth/login` devuelve un JWT HS256 con expiración; secreto en la variable `JWT_SECRETO`.
- [ ] Middleware: `/train`, `/admin/*` y `/ejecuciones` solo para `admin`; `/predict*`, `/impacto/*` y `/predicciones` para cualquier usuario autenticado; `/health` y `/docs` públicos.
- [ ] `/ws` valida el token enviado como `?token=` (el navegador no permite cabeceras en WebSocket).
- [ ] CORS limitado al origen de la SPA (`ORIGEN_SPA`), límite de peticiones por IP (responde 429).
- [ ] `openapi.yaml` actualizado con `securitySchemes: bearerAuth`.
- [ ] Pruebas con `-race`: 401 sin token, 403 con rol incorrecto, 200 con token válido, 429 al superar el límite.

## Dependencias
Ninguna.
