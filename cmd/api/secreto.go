package main

import (
	"fmt"
	"slices"
	"strings"
)

// prefijoSecretoEjemplo marca el valor de JWT_SECRETO de .env.example. Si la
// API arranca con él, cualquiera que lea el repositorio podría firmar tokens
// de administrador, así que se rechaza.
const prefijoSecretoEjemplo = "CAMBIA_ESTE_SECRETO"

// secretosDeEjemplo son marcadores de versiones anteriores de .env.example.
var secretosDeEjemplo = []string{
	"cambia-este-secreto-por-uno-aleatorio-de-32-o-mas",
}

// validarSecretoJWT rechaza los secretos de ejemplo publicados en el
// repositorio. El vacío se acepta aquí (la API genera uno aleatorio con aviso)
// y la longitud mínima la comprueba internal/seguridad.
func validarSecretoJWT(secreto string) error {
	limpio := strings.TrimSpace(secreto)
	if strings.HasPrefix(strings.ToUpper(limpio), prefijoSecretoEjemplo) {
		return fmt.Errorf("JWT_SECRETO todavía tiene el valor de ejemplo de .env.example; genera uno propio (openssl rand -base64 48)")
	}
	if slices.Contains(secretosDeEjemplo, limpio) {
		return fmt.Errorf("JWT_SECRETO es un valor de ejemplo publicado; genera uno propio (openssl rand -base64 48)")
	}
	return nil
}
