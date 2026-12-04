package api

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/almacen"
)

// Límites de las consultas al historial (docs/contrato_api_tb2.md, sección 5).
const (
	limiteEjecucionesPorDefecto  = 20
	limiteEjecucionesMaximo      = 100
	limitePrediccionesPorDefecto = 50
	limitePrediccionesMaximo     = 200
)

// listaEjecuciones es el cuerpo de GET /ejecuciones.
type listaEjecuciones struct {
	Items []almacen.Ejecucion `json:"items"`
}

// ejecucionConMetricas es el cuerpo de GET /ejecuciones/{id}/metricas.
type ejecucionConMetricas struct {
	Ejecucion *almacen.Ejecucion `json:"ejecucion"`
	Metricas  []almacen.Metrica  `json:"metricas"`
}

// listaPredicciones es el cuerpo de GET /predicciones.
type listaPredicciones struct {
	Items []almacen.Prediccion `json:"items"`
}

// leerLimite interpreta el parámetro "limite": vacío usa porDefecto y debe
// ser un entero entre 1 y maximo.
func leerLimite(r *http.Request, porDefecto, maximo int) (int, error) {
	texto := strings.TrimSpace(r.URL.Query().Get("limite"))
	if texto == "" {
		return porDefecto, nil
	}
	limite, err := strconv.Atoi(texto)
	if err != nil || limite < 1 || limite > maximo {
		return 0, fmt.Errorf("parámetro \"limite\" inválido: debe ser un entero entre 1 y %d", maximo)
	}
	return limite, nil
}

// listarEjecuciones atiende GET /ejecuciones (admin): las más recientes primero.
func (s *Servidor) listarEjecuciones(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	limite, err := leerLimite(r, limiteEjecucionesPorDefecto, limiteEjecucionesMaximo)
	if err != nil {
		fallo(w, http.StatusBadRequest, err.Error(), inicio)
		return
	}
	ejecuciones, err := s.repo.UltimasEjecuciones(r.Context(), limite)
	if err != nil {
		fallo(w, http.StatusInternalServerError, fmt.Sprintf("no se pudieron leer las ejecuciones: %v", err), inicio)
		return
	}
	if ejecuciones == nil {
		ejecuciones = []almacen.Ejecucion{}
	}
	responder(w, http.StatusOK, listaEjecuciones{Items: ejecuciones}, inicio)
}

// buscarEjecucion lee la ejecución {id} y responde 404 o 500 si no puede.
func (s *Servidor) buscarEjecucion(w http.ResponseWriter, r *http.Request, inicio time.Time) *almacen.Ejecucion {
	id := r.PathValue("id")
	ejecucion, err := s.repo.ObtenerEjecucion(r.Context(), id)
	switch {
	case errors.Is(err, almacen.ErrNoEncontrado):
		fallo(w, http.StatusNotFound, fmt.Sprintf("no existe la ejecución %q", id), inicio)
		return nil
	case err != nil:
		fallo(w, http.StatusInternalServerError, fmt.Sprintf("no se pudo leer la ejecución: %v", err), inicio)
		return nil
	}
	return ejecucion
}

// obtenerEjecucion atiende GET /ejecuciones/{id} (admin).
func (s *Servidor) obtenerEjecucion(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	if ejecucion := s.buscarEjecucion(w, r, inicio); ejecucion != nil {
		responder(w, http.StatusOK, ejecucion, inicio)
	}
}

// metricasDeEjecucion atiende GET /ejecuciones/{id}/metricas (admin): la
// ejecución y sus métricas por época, en orden.
func (s *Servidor) metricasDeEjecucion(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	ejecucion := s.buscarEjecucion(w, r, inicio)
	if ejecucion == nil {
		return
	}
	metricas, err := s.repo.MetricasDeEjecucion(r.Context(), ejecucion.ID)
	if err != nil {
		fallo(w, http.StatusInternalServerError, fmt.Sprintf("no se pudieron leer las métricas: %v", err), inicio)
		return
	}
	if metricas == nil {
		metricas = []almacen.Metrica{}
	}
	responder(w, http.StatusOK, ejecucionConMetricas{Ejecucion: ejecucion, Metricas: metricas}, inicio)
}

// listarPredicciones atiende GET /predicciones (analista o admin): las
// últimas predicciones guardadas, las más recientes primero. Lee el
// repositorio, nunca la ruta de /predict.
func (s *Servidor) listarPredicciones(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	limite, err := leerLimite(r, limitePrediccionesPorDefecto, limitePrediccionesMaximo)
	if err != nil {
		fallo(w, http.StatusBadRequest, err.Error(), inicio)
		return
	}
	predicciones, err := s.repo.UltimasPredicciones(r.Context(), limite)
	if err != nil {
		fallo(w, http.StatusInternalServerError, fmt.Sprintf("no se pudieron leer las predicciones: %v", err), inicio)
		return
	}
	if predicciones == nil {
		predicciones = []almacen.Prediccion{}
	}
	responder(w, http.StatusOK, listaPredicciones{Items: predicciones}, inicio)
}
