package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"os"
	"runtime"
	"strconv"
	"sync"
	"time"
)

// puertoEstadoPorDefecto es el puerto HTTP de GET /estado (env PUERTO_ESTADO).
const puertoEstadoPorDefecto = 9101

// intervaloCPU es cada cuánto se mide el uso de CPU del proceso.
const intervaloCPU = 2 * time.Second

// respuestaEstado es el cuerpo de GET /estado (docs/contrato_api_tb2.md, sección 5).
type respuestaEstado struct {
	ID             string  `json:"id"`
	Filas          int     `json:"filas"`
	CPUPct         float64 `json:"cpu_pct"`
	MemoriaMB      float64 `json:"memoria_mb"`
	Goroutines     int     `json:"goroutines"`
	SegundosActivo float64 `json:"segundos_activo"`
}

// puertoEstadoDeEntorno lee PUERTO_ESTADO; si falta o es inválido usa 9101.
func puertoEstadoDeEntorno() int {
	if puerto, err := strconv.Atoi(os.Getenv("PUERTO_ESTADO")); err == nil && puerto >= 0 {
		return puerto
	}
	return puertoEstadoPorDefecto
}

// medidorCPU calcula el porcentaje de CPU del proceso entre dos lecturas
// consecutivas: (Δ tiempo de CPU de usuario + sistema) / (Δ tiempo real ×
// núcleos) × 100. Así 100 % significa todos los núcleos ocupados. El tiempo de
// CPU sale de getrusage en Linux/macOS y de GetProcessTimes en Windows; cada
// sistema contabiliza con su propia resolución, por eso los valores no son
// idénticos entre plataformas. Si no se puede medir, queda en 0.
type medidorCPU struct {
	mu         sync.Mutex
	porcentaje float64

	leer          func() (time.Duration, bool)
	nucleos       int
	ultimaCPU     time.Duration
	ultimaLectura time.Time
}

// nuevoMedidorCPU toma la primera lectura de referencia.
func nuevoMedidorCPU(leer func() (time.Duration, bool)) *medidorCPU {
	medidor := &medidorCPU{leer: leer, nucleos: runtime.NumCPU()}
	medidor.ultimaCPU, _ = leer()
	medidor.ultimaLectura = time.Now()
	return medidor
}

// medir actualiza el porcentaje con la CPU usada desde la lectura anterior.
func (m *medidorCPU) medir(ahora time.Time) {
	cpu, ok := m.leer()
	m.mu.Lock()
	defer m.mu.Unlock()
	transcurrido := ahora.Sub(m.ultimaLectura)
	if ok && transcurrido > 0 && m.nucleos > 0 {
		porcentaje := float64(cpu-m.ultimaCPU) / (float64(transcurrido) * float64(m.nucleos)) * 100
		if porcentaje < 0 {
			porcentaje = 0
		}
		if porcentaje > 100 {
			porcentaje = 100
		}
		m.porcentaje = porcentaje
	}
	m.ultimaCPU, m.ultimaLectura = cpu, ahora
}

// valor devuelve el último porcentaje medido.
func (m *medidorCPU) valor() float64 {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.porcentaje
}

// mantener mide cada intervalo hasta que se cancele el contexto.
func (m *medidorCPU) mantener(ctx context.Context, intervalo time.Duration) {
	tic := time.NewTicker(intervalo)
	defer tic.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case ahora := <-tic.C:
			m.medir(ahora)
		}
	}
}

// manejadorEstado sirve GET /estado con la telemetría del nodo. No toca el
// protocolo TCP de logreg: es un servidor HTTP aparte.
func manejadorEstado(id string, filas int, medidor *medidorCPU, inicio time.Time) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /estado", func(w http.ResponseWriter, r *http.Request) {
		var memoria runtime.MemStats
		runtime.ReadMemStats(&memoria)
		estado := respuestaEstado{
			ID:             id,
			Filas:          filas,
			CPUPct:         redondear1(medidor.valor()),
			MemoriaMB:      redondear1(float64(memoria.Alloc) / (1 << 20)),
			Goroutines:     runtime.NumGoroutine(),
			SegundosActivo: redondear1(time.Since(inicio).Seconds()),
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_ = json.NewEncoder(w).Encode(estado)
	})
	return mux
}

// redondear1 deja un decimal.
func redondear1(valor float64) float64 { return math.Round(valor*10) / 10 }

// iniciarServidorEstado escucha GET /estado en el puerto indicado (0 = no se
// inicia) y mide la CPU en segundo plano hasta que se cancele el contexto.
func iniciarServidorEstado(ctx context.Context, puerto int, id string, filas int, inicio time.Time) error {
	if puerto == 0 {
		return nil
	}
	medidor := nuevoMedidorCPU(tiempoCPUProceso)
	go medidor.mantener(ctx, intervaloCPU)

	servidor := &http.Server{
		Addr:              fmt.Sprintf(":%d", puerto),
		Handler:           manejadorEstado(id, filas, medidor, inicio),
		ReadHeaderTimeout: 2 * time.Second,
	}
	errores := make(chan error, 1)
	go func() {
		if err := servidor.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errores <- err
		}
	}()
	go func() {
		<-ctx.Done()
		_ = servidor.Close()
	}()
	// Un puerto ocupado falla de inmediato: se informa antes de seguir.
	select {
	case err := <-errores:
		return fmt.Errorf("no se pudo iniciar /estado en el puerto %d: %w", puerto, err)
	case <-time.After(100 * time.Millisecond):
		return nil
	}
}
