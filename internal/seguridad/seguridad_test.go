package seguridad

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

var secretoDePrueba = []byte("secreto-de-prueba-con-32-bytes!!")

func nuevoFirmadorDePrueba(t *testing.T) *Firmador {
	t.Helper()
	firmador, err := NuevoFirmador(secretoDePrueba, time.Hour)
	if err != nil {
		t.Fatalf("NuevoFirmador: %v", err)
	}
	return firmador
}

func TestEmitirYVerificar(t *testing.T) {
	firmador := nuevoFirmadorDePrueba(t)
	token, expira, err := firmador.Emitir("camila.ibarra@correo.pe", "Camila Ibarra", "admin")
	if err != nil {
		t.Fatalf("Emitir: %v", err)
	}
	if strings.Count(token, ".") != 2 || strings.Contains(token, "=") {
		t.Errorf("el token no tiene el formato JWT compacto: %q", token)
	}
	if faltan := time.Until(expira); faltan < 59*time.Minute || faltan > time.Hour {
		t.Errorf("expira en %v, se esperaba ~1 h", faltan)
	}
	claims, err := firmador.Verificar(token)
	if err != nil {
		t.Fatalf("Verificar: %v", err)
	}
	if claims.Sub != "camila.ibarra@correo.pe" || claims.Nombre != "Camila Ibarra" || claims.Rol != "admin" {
		t.Errorf("claims inesperados: %+v", claims)
	}
	if claims.Exp != expira.Unix() || claims.Iat == 0 || claims.Iat > claims.Exp {
		t.Errorf("iat/exp inconsistentes: %+v", claims)
	}
	cabecera, _ := base64.RawURLEncoding.DecodeString(strings.Split(token, ".")[0])
	if string(cabecera) != `{"alg":"HS256","typ":"JWT"}` {
		t.Errorf("cabecera inesperada: %s", cabecera)
	}
}

func TestSecretoCorto(t *testing.T) {
	if _, err := NuevoFirmador([]byte("corto"), time.Hour); err == nil {
		t.Error("un secreto de menos de 32 bytes debía rechazarse")
	}
	firmador, err := NuevoFirmador(secretoDePrueba, 0)
	if err != nil || firmador.Duracion() != DuracionPorDefecto {
		t.Errorf("duración 0 debía usar %v: %v %v", DuracionPorDefecto, firmador, err)
	}
}

func TestTokensInvalidos(t *testing.T) {
	firmador := nuevoFirmadorDePrueba(t)
	valido, _, _ := firmador.Emitir("a@correo.pe", "A", "analista")
	partes := strings.Split(valido, ".")

	otro, _ := NuevoFirmador([]byte("otro-secreto-distinto-de-32-bytes"), time.Hour)
	ajeno, _, _ := otro.Emitir("a@correo.pe", "A", "admin")

	alterado, _ := firmador.Firmar(Claims{Sub: "a@correo.pe", Rol: "analista", Exp: time.Now().Add(time.Hour).Unix()})
	contenidoAdmin := base64.RawURLEncoding.EncodeToString([]byte(fmt.Sprintf(`{"sub":"a@correo.pe","rol":"admin","exp":%d}`, time.Now().Add(time.Hour).Unix())))
	sinAlgoritmo := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"none","typ":"JWT"}`))

	casos := map[string]string{
		"vacío":                 "",
		"dos partes":            partes[0] + "." + partes[1],
		"basura":                "a.b.c",
		"firma de otro secreto": ajeno,
		"rol cambiado":          strings.Split(alterado, ".")[0] + "." + contenidoAdmin + "." + strings.Split(alterado, ".")[2],
		"alg none":              sinAlgoritmo + "." + partes[1] + ".",
		"alg none con firma":    sinAlgoritmo + "." + partes[1] + "." + partes[2],
		"firma con relleno":     valido + "=",
	}
	for nombre, token := range casos {
		if _, err := firmador.Verificar(token); !errors.Is(err, ErrTokenInvalido) {
			t.Errorf("%s: se esperaba ErrTokenInvalido, llegó %v", nombre, err)
		}
	}

	sinRol, _ := firmador.Firmar(Claims{Sub: "a@correo.pe", Exp: time.Now().Add(time.Hour).Unix()})
	if _, err := firmador.Verificar(sinRol); !errors.Is(err, ErrTokenInvalido) {
		t.Errorf("sin rol: se esperaba ErrTokenInvalido, llegó %v", err)
	}
	futuro, _ := firmador.Firmar(Claims{Sub: "a", Rol: "admin", Iat: time.Now().Add(time.Hour).Unix(), Exp: time.Now().Add(2 * time.Hour).Unix()})
	if _, err := firmador.Verificar(futuro); !errors.Is(err, ErrTokenInvalido) {
		t.Errorf("iat en el futuro: se esperaba ErrTokenInvalido, llegó %v", err)
	}
}

func TestTokenExpiradoYTolerancia(t *testing.T) {
	firmador := nuevoFirmadorDePrueba(t)
	ahora := time.Now()
	expirado, _ := firmador.Firmar(Claims{Sub: "a", Rol: "admin", Iat: ahora.Add(-2 * time.Hour).Unix(), Exp: ahora.Add(-time.Minute).Unix()})
	if _, err := firmador.Verificar(expirado); !errors.Is(err, ErrTokenExpirado) {
		t.Errorf("se esperaba ErrTokenExpirado, llegó %v", err)
	}
	// Vencido hace 10 s: dentro de la tolerancia de reloj.
	reciente, _ := firmador.Firmar(Claims{Sub: "a", Rol: "admin", Exp: ahora.Add(-10 * time.Second).Unix()})
	if _, err := firmador.Verificar(reciente); err != nil {
		t.Errorf("dentro de la tolerancia debía aceptarse: %v", err)
	}
}

func TestContrasenas(t *testing.T) {
	hash, err := HashContrasena("vacunarisk2026")
	if err != nil {
		t.Fatalf("HashContrasena: %v", err)
	}
	if !strings.HasPrefix(hash, "$2a$") || strings.Contains(hash, "vacunarisk2026") {
		t.Errorf("hash inesperado: %q", hash)
	}
	otroHash, _ := HashContrasena("vacunarisk2026")
	if otroHash == hash {
		t.Error("dos hashes de la misma contraseña deben diferir (sal aleatoria)")
	}
	if !CompararContrasena(hash, "vacunarisk2026") {
		t.Error("la contraseña correcta debía aceptarse")
	}
	if CompararContrasena(hash, "otra") || CompararContrasena(hash, "") {
		t.Error("una contraseña incorrecta no debía aceptarse")
	}
	if CompararSinUsuario("vacunarisk2026") {
		t.Error("CompararSinUsuario siempre devuelve false")
	}
	if _, err := HashContrasena(""); err == nil {
		t.Error("una contraseña vacía debía rechazarse")
	}
	if _, err := HashContrasena(strings.Repeat("x", 73)); err == nil {
		t.Error("una contraseña de más de 72 bytes debía rechazarse")
	}
}

// relojFalso permite mover el tiempo del limitador en las pruebas.
type relojFalso struct {
	mu       sync.Mutex
	instante time.Time
}

func (r *relojFalso) ahora() time.Time {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.instante
}

func (r *relojFalso) avanzar(d time.Duration) {
	r.mu.Lock()
	r.instante = r.instante.Add(d)
	r.mu.Unlock()
}

func TestLimitadorVentanaFija(t *testing.T) {
	reloj := &relojFalso{instante: time.Unix(1_000_000, 0)}
	limitador := NuevoLimitador(3, time.Minute)
	limitador.ahora = reloj.ahora

	for intento := 1; intento <= 3; intento++ {
		if ok, _ := limitador.Permitir("1.1.1.1"); !ok {
			t.Fatalf("la petición %d debía pasar", intento)
		}
	}
	reloj.avanzar(20 * time.Second)
	ok, espera := limitador.Permitir("1.1.1.1")
	if ok || espera != 40*time.Second {
		t.Errorf("la cuarta debía rechazarse con 40 s de espera: ok=%v espera=%v", ok, espera)
	}
	if ok, _ := limitador.Permitir("2.2.2.2"); !ok {
		t.Error("otra IP tiene su propio contador")
	}
	reloj.avanzar(40 * time.Second)
	if ok, _ := limitador.Permitir("1.1.1.1"); !ok {
		t.Error("en la ventana siguiente debía pasar")
	}
}

func TestLimitadorLimpiaInactivos(t *testing.T) {
	reloj := &relojFalso{instante: time.Unix(1_000_000, 0)}
	limitador := NuevoLimitador(10, time.Minute)
	limitador.ahora = reloj.ahora
	limitador.Permitir("vieja")
	reloj.avanzar(50 * time.Second)
	limitador.Permitir("nueva")
	reloj.avanzar(15 * time.Second)
	if quedan := limitador.Limpiar(); quedan != 1 || limitador.Clientes() != 1 {
		t.Errorf("debía quedar solo la IP activa, quedan %d", quedan)
	}
}

func TestMantenerLimpioSeDetieneConElContexto(t *testing.T) {
	limitador := NuevoLimitador(10, time.Millisecond)
	limitador.Permitir("a")
	ctx, cancelar := context.WithCancel(context.Background())
	terminado := make(chan struct{})
	go func() {
		limitador.MantenerLimpio(ctx, time.Millisecond)
		close(terminado)
	}()
	limite := time.Now().Add(2 * time.Second)
	for limitador.Clientes() != 0 && time.Now().Before(limite) {
		time.Sleep(time.Millisecond)
	}
	if limitador.Clientes() != 0 {
		t.Error("la limpieza periódica debía borrar la IP inactiva")
	}
	cancelar()
	select {
	case <-terminado:
	case <-time.After(2 * time.Second):
		t.Fatal("MantenerLimpio no terminó al cancelar el contexto")
	}
}

// Bajo -race comprueba el mutex del limitador: muchas goroutines sobre la
// misma IP nunca deben dejar pasar más peticiones que el límite.
func TestLimitadorConcurrente(t *testing.T) {
	const limite, goroutines, porGoroutine = 100, 50, 10
	limitador := NuevoLimitador(limite, time.Hour)
	ctx, cancelar := context.WithCancel(context.Background())
	defer cancelar()
	go limitador.MantenerLimpio(ctx, time.Millisecond) // limpia mientras se usa

	var permitidas, otras atomic.Int64
	var grupo sync.WaitGroup
	for indice := 0; indice < goroutines; indice++ {
		grupo.Add(1)
		go func(n int) {
			defer grupo.Done()
			for intento := 0; intento < porGoroutine; intento++ {
				if ok, _ := limitador.Permitir("10.0.0.1"); ok {
					permitidas.Add(1)
				}
				if ok, _ := limitador.Permitir(fmt.Sprintf("10.1.%d.%d", n, intento)); ok {
					otras.Add(1)
				}
			}
		}(indice)
	}
	grupo.Wait()
	if permitidas.Load() != limite {
		t.Errorf("pasaron %d peticiones de la misma IP, el límite es %d", permitidas.Load(), limite)
	}
	if otras.Load() != goroutines*porGoroutine {
		t.Errorf("las IP distintas debían pasar todas: %d", otras.Load())
	}
}

func TestLimitadorSinLimite(t *testing.T) {
	limitador := NuevoLimitador(0, time.Minute)
	for intento := 0; intento < 1000; intento++ {
		if ok, _ := limitador.Permitir("a"); !ok {
			t.Fatal("con límite 0 todo debe pasar")
		}
	}
}

func TestSegundosReintento(t *testing.T) {
	casos := map[time.Duration]int{0: 1, 300 * time.Millisecond: 1, time.Second: 1, 1500 * time.Millisecond: 2, 40 * time.Second: 40}
	for espera, esperado := range casos {
		if obtenido := SegundosReintento(espera); obtenido != esperado {
			t.Errorf("SegundosReintento(%v) = %d, se esperaba %d", espera, obtenido, esperado)
		}
	}
}

func TestIPCliente(t *testing.T) {
	peticion := httptest.NewRequest("GET", "/", nil)
	peticion.RemoteAddr = "172.18.0.5:51234"
	peticion.Header.Set("X-Forwarded-For", "6.6.6.6, 203.0.113.9")
	if ip := IPCliente(peticion, false); ip != "172.18.0.5" {
		t.Errorf("sin proxy confiable debía usar RemoteAddr, llegó %q", ip)
	}
	if ip := IPCliente(peticion, true); ip != "203.0.113.9" {
		t.Errorf("con proxy debía usar la última IP de X-Forwarded-For, llegó %q", ip)
	}
	peticion.Header.Set("X-Real-IP", "198.51.100.7")
	if ip := IPCliente(peticion, true); ip != "198.51.100.7" {
		t.Errorf("con proxy debía preferir X-Real-IP, llegó %q", ip)
	}
	peticion.RemoteAddr = "sin-puerto"
	if ip := IPCliente(peticion, false); ip != "sin-puerto" {
		t.Errorf("RemoteAddr sin puerto debía usarse tal cual, llegó %q", ip)
	}
}
