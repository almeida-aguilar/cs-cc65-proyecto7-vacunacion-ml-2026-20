package main

import (
	"bufio"
	"os"
	"strings"
	"testing"
)

func TestValidarSecretoJWT(t *testing.T) {
	casos := []struct {
		nombre  string
		secreto string
		valido  bool
	}{
		{"vacío (secreto aleatorio con aviso)", "", true},
		{"secreto propio", "q3J9v1x+H0b2Zk8mR7tP4sW6yA5cE1dF0gL2nU8oI3e=", true},
		{"marcador de .env.example", "CAMBIA_ESTE_SECRETO_genera_uno_con_openssl_rand_base64_48", false},
		{"marcador en minúsculas y con espacios", "  cambia_este_secreto_de_todos_modos_es_largo  ", false},
		{"marcador antiguo", "cambia-este-secreto-por-uno-aleatorio-de-32-o-mas", false},
	}
	for _, caso := range casos {
		t.Run(caso.nombre, func(t *testing.T) {
			err := validarSecretoJWT(caso.secreto)
			if caso.valido && err != nil {
				t.Errorf("se esperaba aceptar el secreto y se obtuvo: %v", err)
			}
			if !caso.valido && err == nil {
				t.Errorf("se esperaba rechazar el secreto %q", caso.secreto)
			}
		})
	}
}

// TestEnvEjemploSeRechaza comprueba que el JWT_SECRETO de .env.example es un
// marcador que la API rechaza: copiar el archivo sin cambiarlo no basta.
func TestEnvEjemploSeRechaza(t *testing.T) {
	archivo, err := os.Open("../../.env.example")
	if err != nil {
		t.Fatalf("no se pudo abrir .env.example: %v", err)
	}
	defer archivo.Close()
	lector := bufio.NewScanner(archivo)
	encontrado := false
	for lector.Scan() {
		linea := strings.TrimSpace(lector.Text())
		valor, ok := strings.CutPrefix(linea, "JWT_SECRETO=")
		if !ok {
			continue
		}
		encontrado = true
		if validarSecretoJWT(valor) == nil {
			t.Errorf("el JWT_SECRETO de .env.example (%q) debería rechazarse", valor)
		}
	}
	if err := lector.Err(); err != nil {
		t.Fatalf("no se pudo leer .env.example: %v", err)
	}
	if !encontrado {
		t.Fatal("no se encontró JWT_SECRETO en .env.example")
	}
}
