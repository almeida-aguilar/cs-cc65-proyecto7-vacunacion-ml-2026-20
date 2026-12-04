package seguridad

import (
	"errors"
	"fmt"
	"sync"

	"golang.org/x/crypto/bcrypt"
)

// CostoBcrypt es el factor de trabajo de bcrypt (2^10 rondas, ~50-100 ms por
// comparación): suficiente para frenar ataques de diccionario sin hacer lento
// el inicio de sesión.
const CostoBcrypt = bcrypt.DefaultCost

// LongitudMaximaContrasena es el límite de bcrypt: ignora lo que pase de 72 bytes,
// así que se rechaza en vez de truncar en silencio.
const LongitudMaximaContrasena = 72

// HashContrasena devuelve el hash bcrypt (con sal aleatoria) de la contraseña.
func HashContrasena(contrasena string) (string, error) {
	if contrasena == "" {
		return "", errors.New("la contraseña no puede estar vacía")
	}
	if len(contrasena) > LongitudMaximaContrasena {
		return "", fmt.Errorf("la contraseña supera los %d bytes que admite bcrypt", LongitudMaximaContrasena)
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(contrasena), CostoBcrypt)
	if err != nil {
		return "", fmt.Errorf("no se pudo calcular el hash de la contraseña: %w", err)
	}
	return string(hash), nil
}

// CompararContrasena indica si la contraseña corresponde al hash. La
// comparación de bcrypt es de tiempo constante.
func CompararContrasena(hash, contrasena string) bool {
	if len(contrasena) > LongitudMaximaContrasena {
		return false
	}
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(contrasena)) == nil
}

var (
	hashFicticioUnaVez sync.Once
	hashFicticio       []byte
)

// CompararSinUsuario gasta el mismo tiempo que CompararContrasena cuando el
// correo no existe, para que el tiempo de respuesta del login no revele qué
// correos están registrados. Siempre devuelve false.
func CompararSinUsuario(contrasena string) bool {
	hashFicticioUnaVez.Do(func() {
		hashFicticio, _ = bcrypt.GenerateFromPassword([]byte("contrasena-ficticia-sin-usuario"), CostoBcrypt)
	})
	if len(contrasena) > LongitudMaximaContrasena {
		contrasena = contrasena[:LongitudMaximaContrasena]
	}
	_ = bcrypt.CompareHashAndPassword(hashFicticio, []byte(contrasena))
	return false
}
