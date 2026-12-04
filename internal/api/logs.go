package api

import (
	"fmt"
	"net/http"
	"sync"
	"time"
)

// capacidadLogs es cuántas líneas recientes guarda la API para GET /admin/logs.
const capacidadLogs = 200

// Orígenes de las líneas de log.
const (
	origenLogAPI     = "api"
	origenLogCluster = "cluster"
)

// lineaLog es una línea del registro de la API.
type lineaLog struct {
	Fecha   time.Time `json:"fecha"`
	Origen  string    `json:"origen"`
	Mensaje string    `json:"mensaje"`
}

// listaLogs es el cuerpo de GET /admin/logs.
type listaLogs struct {
	Items []lineaLog `json:"items"`
}

// registroLogs es un búfer circular con las últimas líneas de log. Un mutex
// protege el búfer (lo escriben varias goroutines: peticiones, entrenamiento,
// sondeo de nodos) y cada línea se reenvía además a la salida original y, como
// evento "log", a los clientes WebSocket.
type registroLogs struct {
	mu       sync.Mutex
	lineas   []lineaLog
	posicion int // próxima posición a sobrescribir cuando el búfer está lleno

	capacidad int
	salida    func(string, ...any)
	eventos   *hub
}

// nuevoRegistroLogs crea el búfer; salida es el Log configurado (log.Printf
// por defecto) y eventos el hub del WebSocket.
func nuevoRegistroLogs(capacidad int, salida func(string, ...any), eventos *hub) *registroLogs {
	return &registroLogs{capacidad: capacidad, salida: salida, eventos: eventos}
}

// registrarAPI es la función Log de la API: escribe en la salida original con
// el mismo formato y guarda la línea con origen "api".
func (r *registroLogs) registrarAPI(formato string, valores ...any) {
	r.salida(formato, valores...)
	r.agregar(origenLogAPI, fmt.Sprintf(formato, valores...))
}

// registrar escribe una línea de otro origen (p. ej. "cluster").
func (r *registroLogs) registrar(origen, formato string, valores ...any) {
	mensaje := fmt.Sprintf(formato, valores...)
	r.salida("[%s] %s", origen, mensaje)
	r.agregar(origen, mensaje)
}

// agregar guarda la línea en el búfer y la publica por WebSocket sin bloquear.
func (r *registroLogs) agregar(origen, mensaje string) {
	linea := lineaLog{Fecha: time.Now().UTC(), Origen: origen, Mensaje: mensaje}
	r.mu.Lock()
	if len(r.lineas) < r.capacidad {
		r.lineas = append(r.lineas, linea)
	} else {
		r.lineas[r.posicion] = linea
		r.posicion = (r.posicion + 1) % r.capacidad
	}
	r.mu.Unlock()
	if r.eventos != nil {
		r.eventos.publicar("log", map[string]string{"origen": origen, "mensaje": mensaje})
	}
}

// ultimas devuelve las últimas n líneas en orden cronológico (la más antigua primero).
func (r *registroLogs) ultimas(n int) []lineaLog {
	r.mu.Lock()
	defer r.mu.Unlock()
	ordenadas := make([]lineaLog, 0, len(r.lineas))
	ordenadas = append(ordenadas, r.lineas[r.posicion:]...)
	ordenadas = append(ordenadas, r.lineas[:r.posicion]...)
	if n > 0 && len(ordenadas) > n {
		ordenadas = ordenadas[len(ordenadas)-n:]
	}
	return ordenadas
}

// adminLogs atiende GET /admin/logs?limite=200 (admin).
func (s *Servidor) adminLogs(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	limite, err := leerLimite(r, capacidadLogs, capacidadLogs)
	if err != nil {
		fallo(w, http.StatusBadRequest, err.Error(), inicio)
		return
	}
	responder(w, http.StatusOK, listaLogs{Items: s.logs.ultimas(limite)}, inicio)
}
