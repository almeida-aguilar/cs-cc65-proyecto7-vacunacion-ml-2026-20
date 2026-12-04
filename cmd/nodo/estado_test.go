package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

func TestManejadorEstado(t *testing.T) {
	medidor := nuevoMedidorCPU(func() (time.Duration, bool) { return 0, true })
	manejador := manejadorEstado("nodo-7", 599653, medidor, time.Now().Add(-90*time.Second))

	respuesta := httptest.NewRecorder()
	manejador.ServeHTTP(respuesta, httptest.NewRequest(http.MethodGet, "/estado", nil))
	if respuesta.Code != http.StatusOK {
		t.Fatalf("estado HTTP %d, se esperaba 200", respuesta.Code)
	}
	var estado map[string]any
	if err := json.Unmarshal(respuesta.Body.Bytes(), &estado); err != nil {
		t.Fatalf("JSON inválido: %v", err)
	}
	for _, campo := range []string{"id", "filas", "cpu_pct", "memoria_mb", "goroutines", "segundos_activo"} {
		if _, ok := estado[campo]; !ok {
			t.Errorf("falta el campo %q del contrato", campo)
		}
	}
	if estado["id"] != "nodo-7" || estado["filas"].(float64) != 599653 {
		t.Errorf("id/filas inesperados: %v", estado)
	}
	if segundos := estado["segundos_activo"].(float64); segundos < 89 || segundos > 120 {
		t.Errorf("segundos_activo = %v, se esperaban unos 90", segundos)
	}
	if estado["goroutines"].(float64) < 1 || estado["memoria_mb"].(float64) <= 0 {
		t.Errorf("goroutines o memoria inesperadas: %v", estado)
	}

	otra := httptest.NewRecorder()
	manejador.ServeHTTP(otra, httptest.NewRequest(http.MethodPost, "/estado", nil))
	if otra.Code != http.StatusMethodNotAllowed {
		t.Errorf("POST /estado: %d, se esperaba 405", otra.Code)
	}
}

// El porcentaje es Δcpu / (Δreal × núcleos) × 100, acotado a [0, 100].
func TestMedidorCPU(t *testing.T) {
	var mu sync.Mutex
	cpu := time.Duration(0)
	leer := func() (time.Duration, bool) {
		mu.Lock()
		defer mu.Unlock()
		return cpu, true
	}
	medidor := nuevoMedidorCPU(leer)
	medidor.nucleos = 4
	base := medidor.ultimaLectura

	mu.Lock()
	cpu = 4 * time.Second // 4 s de CPU en 2 s reales con 4 núcleos = 50 %
	mu.Unlock()
	medidor.medir(base.Add(2 * time.Second))
	if valor := medidor.valor(); valor < 49.9 || valor > 50.1 {
		t.Errorf("cpu_pct = %v, se esperaba 50", valor)
	}

	medidor.medir(base.Add(4 * time.Second)) // sin consumo
	if valor := medidor.valor(); valor != 0 {
		t.Errorf("sin consumo cpu_pct = %v, se esperaba 0", valor)
	}

	mu.Lock()
	cpu += time.Hour // salto imposible: se acota a 100
	mu.Unlock()
	medidor.medir(base.Add(6 * time.Second))
	if valor := medidor.valor(); valor != 100 {
		t.Errorf("cpu_pct acotado = %v, se esperaba 100", valor)
	}
}

// La lectura real de la plataforma devuelve un tiempo creciente.
func TestTiempoCPUProceso(t *testing.T) {
	antes, ok := tiempoCPUProceso()
	if !ok {
		t.Skip("la plataforma no informa el tiempo de CPU")
	}
	suma := 0
	for indice := 0; indice < 20_000_000; indice++ {
		suma += indice % 7
	}
	despues, _ := tiempoCPUProceso()
	if despues < antes || suma < 0 {
		t.Errorf("el tiempo de CPU retrocedió: %v → %v", antes, despues)
	}
}

func TestPuertoEstadoDeEntorno(t *testing.T) {
	t.Setenv("PUERTO_ESTADO", "")
	if puerto := puertoEstadoDeEntorno(); puerto != puertoEstadoPorDefecto {
		t.Errorf("sin variable: %d, se esperaba %d", puerto, puertoEstadoPorDefecto)
	}
	t.Setenv("PUERTO_ESTADO", "9202")
	if puerto := puertoEstadoDeEntorno(); puerto != 9202 {
		t.Errorf("PUERTO_ESTADO=9202: %d", puerto)
	}
	t.Setenv("PUERTO_ESTADO", "abc")
	if puerto := puertoEstadoDeEntorno(); puerto != puertoEstadoPorDefecto {
		t.Errorf("valor inválido: %d, se esperaba %d", puerto, puertoEstadoPorDefecto)
	}
}
