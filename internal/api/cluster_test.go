package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/almacen"
)

func TestDireccionesEstado(t *testing.T) {
	direcciones, err := direccionesEstado([]string{"nodo1:9001", "10.0.0.2:9001", "solo-host"}, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	esperadas := []string{"nodo1:9101", "10.0.0.2:9101", "solo-host:9101"}
	for indice := range esperadas {
		if direcciones[indice] != esperadas[indice] {
			t.Errorf("dirección %d = %q, se esperaba %q", indice, direcciones[indice], esperadas[indice])
		}
	}
	if direcciones, _ := direccionesEstado([]string{"nodo1:9001"}, nil, 9200); direcciones[0] != "nodo1:9200" {
		t.Errorf("puerto explícito: %v", direcciones)
	}
	if direcciones, _ := direccionesEstado([]string{"nodo1:9001"}, []string{"otro:80"}, 0); direcciones[0] != "otro:80" {
		t.Errorf("NODOS_ESTADO debe tener prioridad: %v", direcciones)
	}
	if _, err := direccionesEstado([]string{"a:1", "b:1"}, []string{"c:2"}, 0); err == nil {
		t.Error("se esperaba error si NODOS_ESTADO y NODOS no coinciden en cantidad")
	}
	if _, err := NuevoServidor(Opciones{Nodos: []string{"a:1", "b:1"}, NodosEstado: []string{"c:2"}, Log: silencio,
		SecretoJWT: []byte(secretoDePrueba)}); err == nil {
		t.Error("NuevoServidor debe rechazar NODOS_ESTADO con otra cantidad de direcciones")
	}
}

// nodoDeEstadoFalso sirve GET /estado como cmd/nodo.
func nodoDeEstadoFalso(t *testing.T, id string) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/estado" {
			http.NotFound(w, r)
			return
		}
		fmt.Fprintf(w, `{"id":%q,"filas":599653,"cpu_pct":74.0,"memoria_mb":120.5,"goroutines":18,"segundos_activo":812.3}`, id)
	}))
}

// esperarEstado sondea el detalle hasta que el nodo tenga el estado pedido.
func esperarEstado(t *testing.T, servidor *Servidor, indice int, estado string) estadoNodo {
	t.Helper()
	limite := time.Now().Add(3 * time.Second)
	for time.Now().Before(limite) {
		if nodo := servidor.cluster.detalle()[indice]; nodo.Estado == estado {
			return nodo
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("el nodo %d no llegó al estado %q: %+v", indice, estado, servidor.cluster.detalle()[indice])
	return estadoNodo{}
}

func TestSondeoDeNodos(t *testing.T) {
	sano := nodoDeEstadoFalso(t, "nodo-a")
	defer sano.Close()
	direccionSana := strings.TrimPrefix(sano.URL, "http://")

	servidor, err := NuevoServidor(Opciones{
		Nodos:           []string{"127.0.0.1:9001", "127.0.0.1:9002"},
		NodosEstado:     []string{direccionSana, "127.0.0.1:1"},
		IntervaloSondeo: 20 * time.Millisecond,
		Log:             silencio,
		SecretoJWT:      []byte(secretoDePrueba),
	})
	if err != nil {
		t.Fatalf("NuevoServidor: %v", err)
	}
	defer servidor.Cerrar()

	nodo := esperarEstado(t, servidor, 0, EstadoNodoSano)
	if nodo.ID != "nodo-a" || nodo.Filas != 599653 || nodo.CPUPct != 74 || nodo.MemoriaMB != 120.5 ||
		nodo.Goroutines != 18 || nodo.UltimoLatido == nil || nodo.Direccion != "127.0.0.1:9001" {
		t.Errorf("detalle del nodo sano inesperado: %+v", nodo)
	}
	caido := esperarEstado(t, servidor, 1, EstadoNodoCaido)
	if caido.ID != "nodo-2" || caido.UltimoLatido != nil || caido.Error == "" {
		t.Errorf("detalle del nodo caído inesperado: %+v", caido)
	}

	// /metrics expone nodos_detalle, la serie de latencias y la evaluación de referencia.
	respuesta := peticion(t, servidor, "GET", "/metrics", "")
	var metricas map[string]json.RawMessage
	if err := json.Unmarshal(respuesta.Body.Bytes(), &metricas); err != nil {
		t.Fatalf("JSON inválido: %v", err)
	}
	var cluster struct {
		NodosConfigurados int          `json:"nodos_configurados"`
		NodosDetalle      []estadoNodo `json:"nodos_detalle"`
	}
	if err := json.Unmarshal(metricas["cluster"], &cluster); err != nil || cluster.NodosConfigurados != 2 || len(cluster.NodosDetalle) != 2 {
		t.Errorf("cluster inesperado: %s", metricas["cluster"])
	}

	// Al caer el nodo sano pasa a "caido" y queda registrado en el log.
	sano.Close()
	esperarEstado(t, servidor, 0, EstadoNodoCaido)
	// La línea de log se escribe justo después de actualizar el estado: se espera.
	var encontrado bool
	for limite := time.Now().Add(3 * time.Second); !encontrado && time.Now().Before(limite); time.Sleep(10 * time.Millisecond) {
		for _, linea := range servidor.logs.ultimas(0) {
			if linea.Origen == origenLogCluster && strings.Contains(linea.Mensaje, "nodo-a") && strings.Contains(linea.Mensaje, "no responde") {
				encontrado = true
			}
		}
	}
	if !encontrado {
		t.Errorf("no se registró la caída del nodo en el log: %+v", servidor.logs.ultimas(0))
	}
}

func TestSinSondeoLosNodosQuedanDesconocidos(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, false, []string{"127.0.0.1:1"})
	// El primer sondeo es inmediato: se cierra antes de que termine o falle;
	// en ambos casos el estado es desconocido o caído, nunca sano.
	servidor.Cerrar()
	if estado := servidor.cluster.detalle()[0].Estado; estado == EstadoNodoSano {
		t.Errorf("un nodo inexistente no puede estar sano: %s", estado)
	}
	sinNodos, _ := nuevoServidorDePrueba(t, false, nil)
	defer sinNodos.Cerrar()
	if detalle := sinNodos.cluster.detalle(); detalle == nil || len(detalle) != 0 {
		t.Errorf("sin nodos nodos_detalle debe ser una lista vacía: %#v", detalle)
	}
}

func TestMetricasAgreganSerieYReferencia(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, true, nil)
	defer servidor.Cerrar()
	for indice := 0; indice < 3; indice++ {
		peticion(t, servidor, "POST", "/predict", fmt.Sprintf(`{"entrada":[%d,1]}`, indice))
	}
	respuesta := peticion(t, servidor, "GET", "/metrics", "")
	var metricas struct {
		API struct {
			Latencia struct {
				Total int64     `json:"total_predicciones"`
				Serie []float64 `json:"serie"`
			} `json:"latencia"`
		} `json:"api"`
		Cluster struct {
			NodosDetalle []estadoNodo `json:"nodos_detalle"`
		} `json:"cluster"`
		EvaluacionReferencia struct {
			MetricasPrueba struct {
				AUC float64 `json:"auc"`
			} `json:"metricas_prueba"`
		} `json:"evaluacion_referencia"`
		UltimaEjecucion *almacen.Ejecucion `json:"ultima_ejecucion"`
	}
	if err := json.Unmarshal(respuesta.Body.Bytes(), &metricas); err != nil {
		t.Fatalf("JSON inválido: %v", err)
	}
	if metricas.API.Latencia.Total != 3 || len(metricas.API.Latencia.Serie) != 3 {
		t.Errorf("serie de latencias inesperada: %+v", metricas.API.Latencia)
	}
	if auc := metricas.EvaluacionReferencia.MetricasPrueba.AUC; auc < 0.878 || auc > 0.879 {
		t.Errorf("AUC de referencia = %v, se esperaba 0.878", auc)
	}
	if metricas.Cluster.NodosDetalle == nil {
		t.Error("cluster.nodos_detalle debe ser [] y no null")
	}
}

func TestSerieDeLatenciasGuardaLasUltimas100EnOrden(t *testing.T) {
	var ventana ventanaLatencias
	for valor := 1; valor <= capacidadVentana+50; valor++ {
		ventana.registrar(float64(valor))
	}
	serie := ventana.resumen().Serie
	if len(serie) != capacidadSerie {
		t.Fatalf("la serie tiene %d valores, se esperaban %d", len(serie), capacidadSerie)
	}
	if serie[0] != float64(capacidadVentana+50-capacidadSerie+1) || serie[len(serie)-1] != float64(capacidadVentana+50) {
		t.Errorf("la serie no son las últimas en orden: primero %v, último %v", serie[0], serie[len(serie)-1])
	}
	var vacia ventanaLatencias
	if serie := vacia.resumen().Serie; serie == nil || len(serie) != 0 {
		t.Errorf("sin predicciones la serie debe ser []: %#v", serie)
	}
}

func TestBuferDeLogs(t *testing.T) {
	var salida []string
	var mu sync.Mutex
	registro := nuevoRegistroLogs(3, func(formato string, valores ...any) {
		mu.Lock()
		salida = append(salida, fmt.Sprintf(formato, valores...))
		mu.Unlock()
	}, nil)
	for indice := 1; indice <= 5; indice++ {
		registro.registrarAPI("línea %d", indice)
	}
	ultimas := registro.ultimas(0)
	if len(ultimas) != 3 || ultimas[0].Mensaje != "línea 3" || ultimas[2].Mensaje != "línea 5" || ultimas[0].Origen != origenLogAPI {
		t.Errorf("búfer inesperado: %+v", ultimas)
	}
	if dos := registro.ultimas(2); len(dos) != 2 || dos[0].Mensaje != "línea 4" {
		t.Errorf("ultimas(2) inesperado: %+v", dos)
	}
	if len(salida) != 5 || salida[0] != "línea 1" {
		t.Errorf("la salida original debe recibir todas las líneas: %v", salida)
	}

	// Escrituras concurrentes (con -race no debe haber carreras).
	var grupo sync.WaitGroup
	for indice := 0; indice < 50; indice++ {
		grupo.Add(1)
		go func(indice int) {
			defer grupo.Done()
			registro.registrar(origenLogCluster, "evento %d", indice)
			registro.ultimas(2)
		}(indice)
	}
	grupo.Wait()
	if len(registro.ultimas(0)) != 3 {
		t.Error("el búfer creció por encima de su capacidad")
	}
}

func TestAdminLogsYEventoLog(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, false, nil)
	defer servidor.Cerrar()
	web := httptest.NewServer(servidor.Handler())
	defer web.Close()
	cliente := abrirWebSocket(t, servidor, web)
	defer cliente.Close()
	_ = cliente.SetReadDeadline(time.Now().Add(3 * time.Second))
	var conectado struct {
		Tipo  string                     `json:"tipo"`
		Datos map[string]json.RawMessage `json:"datos"`
	}
	if err := cliente.ReadJSON(&conectado); err != nil || conectado.Tipo != "conectado" {
		t.Fatalf("no llegó el evento conectado: %v", err)
	}
	if _, ok := conectado.Datos["nodos_detalle"]; !ok {
		t.Error("el evento conectado/metricas debe llevar nodos_detalle")
	}
	if _, ok := conectado.Datos["goroutines"]; !ok {
		t.Error("el evento conectado debe conservar los campos de infoAPI")
	}

	servidor.log("mensaje de prueba %d", 42)

	for {
		var evento struct {
			Tipo  string            `json:"tipo"`
			Datos map[string]string `json:"datos"`
		}
		if err := cliente.ReadJSON(&evento); err != nil {
			t.Fatalf("no llegó el evento log: %v", err)
		}
		if evento.Tipo == "log" {
			if evento.Datos["origen"] != "api" || evento.Datos["mensaje"] != "mensaje de prueba 42" {
				t.Errorf("evento log inesperado: %+v", evento.Datos)
			}
			break
		}
	}

	respuesta := peticion(t, servidor, "GET", "/admin/logs?limite=1", "")
	var lista listaLogs
	if err := json.Unmarshal(respuesta.Body.Bytes(), &lista); err != nil || len(lista.Items) != 1 ||
		lista.Items[0].Mensaje != "mensaje de prueba 42" || lista.Items[0].Fecha.IsZero() {
		t.Errorf("GET /admin/logs inesperado: %d %s", respuesta.Code, respuesta.Body.String())
	}
	for _, limite := range []string{"0", "201", "x"} {
		if respuesta := peticion(t, servidor, "GET", "/admin/logs?limite="+limite, ""); respuesta.Code != http.StatusBadRequest {
			t.Errorf("limite=%s: estado %d, se esperaba 400", limite, respuesta.Code)
		}
	}
}

func TestAdminEscalamiento(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, false, nil)
	defer servidor.Cerrar()
	respuesta := peticion(t, servidor, "GET", "/admin/escalamiento", "")
	if respuesta.Code != http.StatusOK {
		t.Fatalf("estado %d: %s", respuesta.Code, respuesta.Body.String())
	}
	var lista listaEscalamiento
	if err := json.Unmarshal(respuesta.Body.Bytes(), &lista); err != nil {
		t.Fatalf("JSON inválido: %v", err)
	}
	if len(lista.Items) != 6 {
		t.Fatalf("se esperaban 6 filas (3 por serie), llegaron %d", len(lista.Items))
	}
	primera, unNucleo := lista.Items[0], lista.Items[5]
	if primera.Nodos != 1 || primera.NucleosPorNodo != "todos" || primera.Speedup != 1 || primera.Segundos != 0.7772 {
		t.Errorf("primera fila inesperada: %+v", primera)
	}
	// Serie de 1 núcleo: 5.3599 / 1.4751 ≈ 3.634.
	if unNucleo.Nodos != 4 || unNucleo.NucleosPorNodo != "1" || unNucleo.Speedup != 3.634 || unNucleo.PerdidaFinal != 0.214779382251 {
		t.Errorf("fila de 4 nodos con 1 núcleo inesperada: %+v", unNucleo)
	}
}

func TestParsearEscalamientoValida(t *testing.T) {
	casos := map[string]string{
		"vacío":         "nodos,workers_nodo,perdida_final,segundos\n",
		"sin columna":   "nodos,perdida_final,segundos\n1,0.2,1\n",
		"sin 1 nodo":    "nodos,workers_nodo,perdida_final,segundos\n2,0,0.2,1\n",
		"no numérico":   "nodos,workers_nodo,perdida_final,segundos\nuno,0,0.2,1\n",
		"segundos cero": "nodos,workers_nodo,perdida_final,segundos\n1,0,0.2,0\n",
	}
	for nombre, contenido := range casos {
		if _, err := parsearEscalamiento([]byte(contenido)); err == nil {
			t.Errorf("%s: se esperaba error", nombre)
		}
	}
	filas, err := parsearEscalamiento([]byte(bomUTF8 + "nodos,workers_nodo,perdida_final,segundos\r\n1,2,0.2,2\r\n2,2,0.2,1\r\n"))
	if err != nil || len(filas) != 2 || filas[1].Speedup != 2 || filas[0].NucleosPorNodo != "2" {
		t.Errorf("CSV con BOM y CRLF: %v %+v", err, filas)
	}
}
