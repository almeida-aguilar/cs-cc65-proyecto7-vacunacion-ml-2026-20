package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"sync"
	"time"
)

// Telemetría de los nodos ML (docs/contrato_api_tb2.md, sección 5).
const (
	// PuertoEstadoPorDefecto es el puerto HTTP de GET /estado en cada nodo.
	PuertoEstadoPorDefecto = 9101
	// IntervaloSondeoPorDefecto es cada cuánto se consulta a cada nodo.
	IntervaloSondeoPorDefecto = 5 * time.Second
	// tiempoMaximoSondeo es la espera máxima de una consulta a un nodo.
	tiempoMaximoSondeo = time.Second
)

// Estados de un nodo vistos desde la API.
const (
	EstadoNodoSano        = "healthy"
	EstadoNodoCaido       = "caido"
	EstadoNodoDesconocido = "desconocido"
)

// estadoNodo es una fila de cluster.nodos_detalle.
type estadoNodo struct {
	ID              string     `json:"id"`
	Direccion       string     `json:"direccion"`
	DireccionEstado string     `json:"direccion_estado"`
	Estado          string     `json:"estado"`
	Filas           int64      `json:"filas"`
	CPUPct          float64    `json:"cpu_pct"`
	MemoriaMB       float64    `json:"memoria_mb"`
	Goroutines      int        `json:"goroutines"`
	SegundosActivo  float64    `json:"segundos_activo"`
	UltimoLatido    *time.Time `json:"ultimo_latido"`
	Error           string     `json:"error,omitempty"`
}

// respuestaEstadoNodo es el cuerpo de GET /estado de cmd/nodo.
type respuestaEstadoNodo struct {
	ID             string  `json:"id"`
	Filas          int64   `json:"filas"`
	CPUPct         float64 `json:"cpu_pct"`
	MemoriaMB      float64 `json:"memoria_mb"`
	Goroutines     int     `json:"goroutines"`
	SegundosActivo float64 `json:"segundos_activo"`
}

// monitorNodos guarda el último estado conocido de cada nodo. Cada nodo tiene
// su propia goroutine de sondeo; todas escriben en la misma lista, así que un
// mutex la protege. /metrics y el WebSocket solo leen una copia.
type monitorNodos struct {
	mu        sync.Mutex
	nodos     []estadoNodo
	cliente   *http.Client
	intervalo time.Duration
}

// direccionesEstado calcula la dirección HTTP de cada nodo: las de
// NODOS_ESTADO si se dieron (una por nodo de NODOS) o, si no, el host de cada
// dirección de NODOS con el puerto de estado.
func direccionesEstado(nodos, explicitas []string, puerto int) ([]string, error) {
	if len(explicitas) > 0 {
		if len(nodos) > 0 && len(explicitas) != len(nodos) {
			return nil, fmt.Errorf("NODOS_ESTADO tiene %d direcciones y NODOS tiene %d: deben coincidir", len(explicitas), len(nodos))
		}
		return append([]string(nil), explicitas...), nil
	}
	if puerto <= 0 {
		puerto = PuertoEstadoPorDefecto
	}
	direcciones := make([]string, len(nodos))
	for indice, nodo := range nodos {
		host, _, err := net.SplitHostPort(nodo)
		if err != nil {
			host = nodo // sin puerto: se toma todo como host
		}
		direcciones[indice] = net.JoinHostPort(host, strconv.Itoa(puerto))
	}
	return direcciones, nil
}

// nuevoMonitorNodos prepara el estado inicial ("desconocido") de cada nodo.
func nuevoMonitorNodos(opciones Opciones) (*monitorNodos, error) {
	direcciones, err := direccionesEstado(opciones.Nodos, opciones.NodosEstado, opciones.PuertoEstado)
	if err != nil {
		return nil, err
	}
	intervalo := opciones.IntervaloSondeo
	if intervalo <= 0 {
		intervalo = IntervaloSondeoPorDefecto
	}
	monitor := &monitorNodos{
		nodos:     make([]estadoNodo, len(direcciones)),
		cliente:   &http.Client{Timeout: tiempoMaximoSondeo},
		intervalo: intervalo,
	}
	for indice, direccion := range direcciones {
		monitor.nodos[indice] = estadoNodo{
			ID:              fmt.Sprintf("nodo-%d", indice+1),
			DireccionEstado: direccion,
			Estado:          EstadoNodoDesconocido,
		}
		if indice < len(opciones.Nodos) {
			monitor.nodos[indice].Direccion = opciones.Nodos[indice]
		}
	}
	return monitor, nil
}

// detalle devuelve una copia del estado de todos los nodos (nunca nil).
func (m *monitorNodos) detalle() []estadoNodo {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append(make([]estadoNodo, 0, len(m.nodos)), m.nodos...)
}

// iniciarSondeo lanza una goroutine por nodo. Se detienen con el contexto del
// servidor y Cerrar las espera (WaitGroup trabajos).
func (s *Servidor) iniciarSondeo() {
	for indice := range s.cluster.nodos {
		s.trabajos.Add(1)
		go func(indice int) {
			defer s.trabajos.Done()
			s.sondearNodo(s.ctx, indice)
		}(indice)
	}
}

// sondearNodo consulta GET /estado del nodo al inicio y luego en cada tic.
func (s *Servidor) sondearNodo(ctx context.Context, indice int) {
	tic := time.NewTicker(s.cluster.intervalo)
	defer tic.Stop()
	for {
		s.actualizarNodo(ctx, indice)
		select {
		case <-ctx.Done():
			return
		case <-tic.C:
		}
	}
}

// actualizarNodo hace una consulta y guarda el resultado. Los cambios de
// estado (sano ↔ caído) se escriben en el log con origen "cluster".
func (s *Servidor) actualizarNodo(ctx context.Context, indice int) {
	s.cluster.mu.Lock()
	direccion := s.cluster.nodos[indice].DireccionEstado
	s.cluster.mu.Unlock()

	respuesta, err := s.cluster.consultar(ctx, direccion)
	if ctx.Err() != nil {
		return // el servidor se está cerrando: no se marca el nodo como caído
	}

	s.cluster.mu.Lock()
	nodo := &s.cluster.nodos[indice]
	anterior := nodo.Estado
	if err != nil {
		nodo.Estado = EstadoNodoCaido
		nodo.Error = err.Error()
	} else {
		ahora := time.Now().UTC()
		if respuesta.ID != "" {
			nodo.ID = respuesta.ID
		}
		nodo.Estado = EstadoNodoSano
		nodo.Filas = respuesta.Filas
		nodo.CPUPct = respuesta.CPUPct
		nodo.MemoriaMB = respuesta.MemoriaMB
		nodo.Goroutines = respuesta.Goroutines
		nodo.SegundosActivo = respuesta.SegundosActivo
		nodo.UltimoLatido = &ahora
		nodo.Error = ""
	}
	actual, id := nodo.Estado, nodo.ID
	s.cluster.mu.Unlock()

	switch {
	case actual == anterior:
	case actual == EstadoNodoCaido:
		s.logs.registrar(origenLogCluster, "%s (%s) no responde: %v", id, direccion, err)
	default:
		s.logs.registrar(origenLogCluster, "%s (%s) responde: estado %s", id, direccion, actual)
	}
}

// consultar pide GET http://direccion/estado con un tiempo máximo de 1 s.
func (m *monitorNodos) consultar(ctx context.Context, direccion string) (*respuestaEstadoNodo, error) {
	ctx, cancelar := context.WithTimeout(ctx, tiempoMaximoSondeo)
	defer cancelar()
	solicitud, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+direccion+"/estado", nil)
	if err != nil {
		return nil, fmt.Errorf("dirección de estado inválida: %w", err)
	}
	respuesta, err := m.cliente.Do(solicitud)
	if err != nil {
		return nil, fmt.Errorf("no se pudo consultar el nodo: %w", err)
	}
	defer respuesta.Body.Close()
	if respuesta.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("el nodo respondió %d", respuesta.StatusCode)
	}
	var estado respuestaEstadoNodo
	if err := json.NewDecoder(http.MaxBytesReader(nil, respuesta.Body, limiteCuerpo)).Decode(&estado); err != nil {
		return nil, fmt.Errorf("respuesta de estado inválida: %w", err)
	}
	return &estado, nil
}

// instantaneaConNodos es el evento "metricas" (y "conectado") del WebSocket:
// los campos de infoAPI más nodos_detalle.
type instantaneaConNodos struct {
	infoAPI
	NodosDetalle []estadoNodo `json:"nodos_detalle"`
}

// instantaneaWS arma el evento de métricas del WebSocket.
func (s *Servidor) instantaneaWS() instantaneaConNodos {
	return instantaneaConNodos{infoAPI: s.instantanea(), NodosDetalle: s.cluster.detalle()}
}
