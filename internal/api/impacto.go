package api

import (
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/impacto"
)

// impactoResumen atiende GET /impacto/resumen (analista o admin): devuelve el
// resumen nacional versionado en internal/impacto/datos/resumen.json.
func (s *Servidor) impactoResumen(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	resumen, err := impacto.ResumenImpacto()
	if err != nil {
		fallo(w, http.StatusInternalServerError, fmt.Sprintf("no se pudo leer el resumen de impacto: %v", err), inicio)
		return
	}
	responder(w, http.StatusOK, resumen, inicio)
}

// impactoTerritorios atiende GET /impacto/territorios (analista o admin) con
// los filtros nivel, departamento, zona, orden, limite y min_personas.
// Un parámetro inválido responde 400.
func (s *Servidor) impactoTerritorios(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	parametros, err := impacto.ParametrosDesdeConsulta(r.URL.Query())
	if err != nil {
		fallo(w, http.StatusBadRequest, err.Error(), inicio)
		return
	}
	respuesta, err := impacto.ConsultarTerritorios(parametros)
	var errorParametro *impacto.ErrorParametro
	switch {
	case errors.As(err, &errorParametro):
		fallo(w, http.StatusBadRequest, err.Error(), inicio)
		return
	case err != nil:
		fallo(w, http.StatusInternalServerError, fmt.Sprintf("no se pudieron leer los territorios: %v", err), inicio)
		return
	}
	responder(w, http.StatusOK, respuesta, inicio)
}
