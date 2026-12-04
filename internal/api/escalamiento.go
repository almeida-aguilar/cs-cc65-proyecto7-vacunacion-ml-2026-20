package api

import (
	"bytes"
	"embed"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io/fs"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Evidencias versionadas que la API sirve a la pantalla de clúster. Son copias
// de reports/pc4/escalamiento_cluster*.csv y reports/go/completo_metricas.json:
// reports/ no viaja a la imagen Docker, así que se embeben en el binario. Para
// refrescarlas tras regenerar los reportes, desde la raíz del repo:
//
//	cp reports/pc4/escalamiento_cluster*.csv reports/go/completo_metricas.json internal/api/datos/
//
//go:embed datos/escalamiento_cluster*.csv
var archivosEscalamiento embed.FS

//go:embed datos/completo_metricas.json
var evaluacionReferenciaJSON []byte

// bomUTF8 es la marca de orden de bytes que algunos editores dejan al inicio del CSV.
const bomUTF8 = "\xef\xbb\xbf"

// filaEscalamiento es un elemento de GET /admin/escalamiento.
type filaEscalamiento struct {
	Nodos          int     `json:"nodos"`
	NucleosPorNodo string  `json:"nucleos_por_nodo"`
	Segundos       float64 `json:"segundos"`
	Speedup        float64 `json:"speedup"`
	PerdidaFinal   float64 `json:"perdida_final"`
}

// listaEscalamiento es el cuerpo de GET /admin/escalamiento.
type listaEscalamiento struct {
	Items []filaEscalamiento `json:"items"`
}

var (
	cargaEscalamiento sync.Once
	filasEscalamiento []filaEscalamiento
	errEscalamiento   error

	cargaEvaluacion      sync.Once
	evaluacionReferencia json.RawMessage
	errEvaluacion        error
)

// leerEscalamiento lee una sola vez todos los CSV embebidos, en orden de
// nombre (primero la serie con todos los núcleos y luego la de 1 núcleo).
func leerEscalamiento() ([]filaEscalamiento, error) {
	cargaEscalamiento.Do(func() {
		nombres, err := fs.Glob(archivosEscalamiento, "datos/escalamiento_cluster*.csv")
		if err != nil {
			errEscalamiento = fmt.Errorf("no se pudieron listar los CSV de escalamiento: %w", err)
			return
		}
		sort.Strings(nombres)
		for _, nombre := range nombres {
			contenido, err := archivosEscalamiento.ReadFile(nombre)
			if err != nil {
				errEscalamiento = fmt.Errorf("no se pudo leer %s: %w", nombre, err)
				return
			}
			serie, err := parsearEscalamiento(contenido)
			if err != nil {
				errEscalamiento = fmt.Errorf("%s: %w", nombre, err)
				return
			}
			filasEscalamiento = append(filasEscalamiento, serie...)
		}
	})
	return filasEscalamiento, errEscalamiento
}

// parsearEscalamiento convierte un CSV con cabecera
// nodos,workers_nodo,filas,epocas,perdida_final,segundos en filas con speedup
// = segundos del caso de 1 nodo de la misma serie ÷ segundos.
func parsearEscalamiento(contenido []byte) ([]filaEscalamiento, error) {
	registros, err := csv.NewReader(bytes.NewReader(contenido)).ReadAll()
	if err != nil {
		return nil, fmt.Errorf("CSV inválido: %w", err)
	}
	if len(registros) < 2 {
		return nil, fmt.Errorf("el CSV no tiene filas")
	}
	columnas := map[string]int{}
	for indice, nombre := range registros[0] {
		columnas[strings.TrimSpace(strings.TrimPrefix(nombre, bomUTF8))] = indice
	}
	for _, requerida := range []string{"nodos", "workers_nodo", "perdida_final", "segundos"} {
		if _, ok := columnas[requerida]; !ok {
			return nil, fmt.Errorf("falta la columna %q", requerida)
		}
	}

	filas := make([]filaEscalamiento, 0, len(registros)-1)
	base := 0.0
	for numero, registro := range registros[1:] {
		nodos, err1 := strconv.Atoi(registro[columnas["nodos"]])
		workers, err2 := strconv.Atoi(registro[columnas["workers_nodo"]])
		perdida, err3 := strconv.ParseFloat(registro[columnas["perdida_final"]], 64)
		segundos, err4 := strconv.ParseFloat(registro[columnas["segundos"]], 64)
		if err1 != nil || err2 != nil || err3 != nil || err4 != nil || segundos <= 0 {
			return nil, fmt.Errorf("la fila %d no es válida", numero+2)
		}
		nucleos := "todos"
		if workers > 0 {
			nucleos = strconv.Itoa(workers)
		}
		if nodos == 1 {
			base = segundos
		}
		filas = append(filas, filaEscalamiento{
			Nodos: nodos, NucleosPorNodo: nucleos, Segundos: segundos, PerdidaFinal: perdida,
		})
	}
	if base == 0 {
		return nil, fmt.Errorf("falta el caso de 1 nodo para calcular el speedup")
	}
	for indice := range filas {
		filas[indice].Speedup = math.Round(base/filas[indice].Segundos*1000) / 1000
	}
	return filas, nil
}

// leerEvaluacionReferencia devuelve reports/go/completo_metricas.json compactado.
func leerEvaluacionReferencia() (json.RawMessage, error) {
	cargaEvaluacion.Do(func() {
		var compacto bytes.Buffer
		if err := json.Compact(&compacto, evaluacionReferenciaJSON); err != nil {
			errEvaluacion = fmt.Errorf("completo_metricas.json inválido: %w", err)
			return
		}
		evaluacionReferencia = compacto.Bytes()
	})
	return evaluacionReferencia, errEvaluacion
}

// adminEscalamiento atiende GET /admin/escalamiento (admin).
func (s *Servidor) adminEscalamiento(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	filas, err := leerEscalamiento()
	if err != nil {
		fallo(w, http.StatusInternalServerError, fmt.Sprintf("no se pudo leer el escalamiento: %v", err), inicio)
		return
	}
	responder(w, http.StatusOK, listaEscalamiento{Items: filas}, inicio)
}
