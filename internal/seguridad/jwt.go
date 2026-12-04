// Package seguridad reúne las piezas de seguridad de la API: tokens JWT HS256
// firmados con la librería estándar, contraseñas con bcrypt, un limitador de
// peticiones por IP y la obtención de la IP real del cliente detrás de un proxy.
// No depende de los demás paquetes del proyecto.
package seguridad

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

// LongitudMinimaSecreto es el tamaño mínimo de la clave HMAC: para HS256 la
// RFC 7518 (sección 3.2) exige al menos el tamaño del hash, 256 bits.
const LongitudMinimaSecreto = 32

// ToleranciaReloj absorbe pequeñas diferencias de reloj al validar exp e iat.
const ToleranciaReloj = 30 * time.Second

// DuracionPorDefecto es la vigencia de un token cuando no se configura otra.
const DuracionPorDefecto = 8 * time.Hour

// Errores de verificación. ErrTokenExpirado se distingue para poder dar un
// mensaje más útil; ambos terminan en 401.
var (
	ErrTokenInvalido = errors.New("token inválido")
	ErrTokenExpirado = errors.New("el token expiró")
)

// Claims son los datos que viajan firmados en el token.
type Claims struct {
	Sub    string `json:"sub"`    // correo del usuario
	Nombre string `json:"nombre"` // nombre para mostrar
	Rol    string `json:"rol"`    // analista | admin
	Iat    int64  `json:"iat"`    // emitido (segundos Unix)
	Exp    int64  `json:"exp"`    // expira (segundos Unix)
}

// cabecera es el encabezado JOSE del token.
type cabecera struct {
	Alg string `json:"alg"`
	Typ string `json:"typ"`
}

// cabeceraHS256 se calcula una sola vez: es igual en todos los tokens.
var cabeceraHS256 = codificar(mustJSON(cabecera{Alg: "HS256", Typ: "JWT"}))

// Firmador emite y verifica tokens JWT HS256 con un secreto compartido. Es de
// solo lectura tras crearse, así que se puede usar desde muchas goroutines.
type Firmador struct {
	secreto  []byte
	duracion time.Duration
	ahora    func() time.Time
}

// NuevoFirmador crea un firmador. El secreto debe tener al menos
// LongitudMinimaSecreto bytes; una duración <= 0 usa DuracionPorDefecto.
func NuevoFirmador(secreto []byte, duracion time.Duration) (*Firmador, error) {
	if len(secreto) < LongitudMinimaSecreto {
		return nil, fmt.Errorf("el secreto JWT debe tener al menos %d bytes y tiene %d", LongitudMinimaSecreto, len(secreto))
	}
	if duracion <= 0 {
		duracion = DuracionPorDefecto
	}
	return &Firmador{secreto: append([]byte(nil), secreto...), duracion: duracion, ahora: time.Now}, nil
}

// Duracion devuelve la vigencia de los tokens que emite el firmador.
func (f *Firmador) Duracion() time.Duration { return f.duracion }

// Emitir crea un token para el usuario con iat = ahora y exp = ahora + duración.
// Devuelve también el instante de expiración.
func (f *Firmador) Emitir(correo, nombre, rol string) (string, time.Time, error) {
	ahora := f.ahora().UTC()
	expira := ahora.Add(f.duracion).Truncate(time.Second)
	token, err := f.Firmar(Claims{Sub: correo, Nombre: nombre, Rol: rol, Iat: ahora.Unix(), Exp: expira.Unix()})
	if err != nil {
		return "", time.Time{}, err
	}
	return token, expira, nil
}

// Firmar serializa y firma claims arbitrarios (útil en pruebas para fabricar
// tokens expirados).
func (f *Firmador) Firmar(claims Claims) (string, error) {
	contenido, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("no se pudieron serializar los claims: %w", err)
	}
	firmado := cabeceraHS256 + "." + codificar(contenido)
	return firmado + "." + codificar(f.firma(firmado)), nil
}

// Verificar comprueba el formato, el algoritmo, la firma (en tiempo constante)
// y la vigencia del token, y devuelve sus claims.
func (f *Firmador) Verificar(token string) (*Claims, error) {
	partes := strings.Split(token, ".")
	if len(partes) != 3 {
		return nil, fmt.Errorf("%w: se esperaban 3 partes", ErrTokenInvalido)
	}
	crudo, err := decodificar(partes[0])
	if err != nil {
		return nil, fmt.Errorf("%w: cabecera mal codificada", ErrTokenInvalido)
	}
	var encabezado cabecera
	if err := json.Unmarshal(crudo, &encabezado); err != nil {
		return nil, fmt.Errorf("%w: cabecera no es JSON", ErrTokenInvalido)
	}
	// Se exige HS256: así no se aceptan "none" ni la confusión de algoritmos.
	if encabezado.Alg != "HS256" {
		return nil, fmt.Errorf("%w: algoritmo %q no permitido", ErrTokenInvalido, encabezado.Alg)
	}
	firma, err := decodificar(partes[2])
	if err != nil {
		return nil, fmt.Errorf("%w: firma mal codificada", ErrTokenInvalido)
	}
	if !hmac.Equal(firma, f.firma(partes[0]+"."+partes[1])) {
		return nil, fmt.Errorf("%w: firma incorrecta", ErrTokenInvalido)
	}

	crudo, err = decodificar(partes[1])
	if err != nil {
		return nil, fmt.Errorf("%w: contenido mal codificado", ErrTokenInvalido)
	}
	var claims Claims
	if err := json.Unmarshal(crudo, &claims); err != nil {
		return nil, fmt.Errorf("%w: contenido no es JSON", ErrTokenInvalido)
	}
	if claims.Sub == "" || claims.Rol == "" || claims.Exp == 0 {
		return nil, fmt.Errorf("%w: faltan sub, rol o exp", ErrTokenInvalido)
	}
	ahora := f.ahora()
	if ahora.After(time.Unix(claims.Exp, 0).Add(ToleranciaReloj)) {
		return nil, ErrTokenExpirado
	}
	if claims.Iat != 0 && time.Unix(claims.Iat, 0).After(ahora.Add(ToleranciaReloj)) {
		return nil, fmt.Errorf("%w: emitido en el futuro", ErrTokenInvalido)
	}
	return &claims, nil
}

// firma calcula HMAC-SHA256 del texto con el secreto.
func (f *Firmador) firma(texto string) []byte {
	mac := hmac.New(sha256.New, f.secreto)
	mac.Write([]byte(texto))
	return mac.Sum(nil)
}

// SecretoAleatorio genera un secreto de 32 bytes con crypto/rand.
func SecretoAleatorio() ([]byte, error) {
	secreto := make([]byte, LongitudMinimaSecreto)
	if _, err := rand.Read(secreto); err != nil {
		return nil, fmt.Errorf("no se pudo generar el secreto JWT: %w", err)
	}
	return secreto, nil
}

// codificar usa base64url sin relleno, como exige JWT (RFC 7515).
func codificar(datos []byte) string { return base64.RawURLEncoding.EncodeToString(datos) }

// decodificar rechaza el relleno "=" y los caracteres fuera de base64url.
func decodificar(texto string) ([]byte, error) {
	if strings.ContainsRune(texto, '=') {
		return nil, errors.New("base64url con relleno")
	}
	return base64.RawURLEncoding.DecodeString(texto)
}

// mustJSON serializa un valor que no puede fallar (solo cadenas).
func mustJSON(valor any) []byte {
	salida, err := json.Marshal(valor)
	if err != nil {
		panic(err)
	}
	return salida
}
