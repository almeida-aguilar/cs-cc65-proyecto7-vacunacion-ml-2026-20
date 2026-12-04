package seguridad

import (
	"context"
	"math"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// ventanaCliente cuenta las peticiones de una clave dentro de su ventana actual.
type ventanaCliente struct {
	inicio time.Time
	cuenta int
}

// Limitador aplica un máximo de peticiones por clave (normalmente la IP) en
// ventanas fijas de duración constante. Un solo sync.Mutex protege el mapa:
// cada operación es O(1) y no hace E/S, así que la sección crítica es mínima y
// no frena a /predict.
type Limitador struct {
	limite  int
	ventana time.Duration
	ahora   func() time.Time

	mu       sync.Mutex
	clientes map[string]*ventanaCliente
}

// NuevoLimitador crea un limitador de limite peticiones por ventana
// (por ejemplo 600 por minuto). limite <= 0 deja pasar todo.
func NuevoLimitador(limite int, ventana time.Duration) *Limitador {
	if ventana <= 0 {
		ventana = time.Minute
	}
	return &Limitador{limite: limite, ventana: ventana, ahora: time.Now, clientes: map[string]*ventanaCliente{}}
}

// Limite devuelve el máximo de peticiones por ventana.
func (l *Limitador) Limite() int { return l.limite }

// Permitir registra una petición de la clave. Si se superó el límite devuelve
// false y cuánto falta para que se abra la siguiente ventana.
func (l *Limitador) Permitir(clave string) (bool, time.Duration) {
	if l.limite <= 0 {
		return true, 0
	}
	ahora := l.ahora()
	l.mu.Lock()
	defer l.mu.Unlock()
	cliente, existe := l.clientes[clave]
	if !existe || ahora.Sub(cliente.inicio) >= l.ventana {
		l.clientes[clave] = &ventanaCliente{inicio: ahora, cuenta: 1}
		return true, 0
	}
	if cliente.cuenta >= l.limite {
		return false, cliente.inicio.Add(l.ventana).Sub(ahora)
	}
	cliente.cuenta++
	return true, 0
}

// Limpiar borra las claves cuya ventana ya terminó (clientes inactivos) y
// devuelve cuántas quedan. Evita que el mapa crezca sin límite.
func (l *Limitador) Limpiar() int {
	ahora := l.ahora()
	l.mu.Lock()
	defer l.mu.Unlock()
	for clave, cliente := range l.clientes {
		if ahora.Sub(cliente.inicio) >= l.ventana {
			delete(l.clientes, clave)
		}
	}
	return len(l.clientes)
}

// Clientes devuelve cuántas claves se están siguiendo.
func (l *Limitador) Clientes() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return len(l.clientes)
}

// MantenerLimpio llama a Limpiar cada intervalo hasta que se cancele el
// contexto. Bloquea: se lanza en su propia goroutine.
func (l *Limitador) MantenerLimpio(ctx context.Context, intervalo time.Duration) {
	if intervalo <= 0 {
		intervalo = l.ventana
	}
	reloj := time.NewTicker(intervalo)
	defer reloj.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-reloj.C:
			l.Limpiar()
		}
	}
}

// SegundosReintento convierte la espera en el valor de la cabecera
// Retry-After: segundos enteros, redondeados hacia arriba y como mínimo 1.
func SegundosReintento(espera time.Duration) int {
	segundos := int(math.Ceil(espera.Seconds()))
	if segundos < 1 {
		return 1
	}
	return segundos
}

// IPCliente devuelve la IP del cliente. Solo si confiarProxy es true se usan
// las cabeceras del proxy inverso (nginx): primero X-Real-IP y, si falta, la
// última entrada de X-Forwarded-For, que es la que agregó el proxy (las
// anteriores las puede inventar el cliente). Sin proxy confiable esas
// cabeceras se ignoran, porque cualquiera podría falsificarlas para evadir el
// límite.
func IPCliente(r *http.Request, confiarProxy bool) string {
	if confiarProxy {
		if ip := strings.TrimSpace(r.Header.Get("X-Real-IP")); ip != "" {
			return ip
		}
		if reenviada := r.Header.Get("X-Forwarded-For"); reenviada != "" {
			partes := strings.Split(reenviada, ",")
			if ip := strings.TrimSpace(partes[len(partes)-1]); ip != "" {
				return ip
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
