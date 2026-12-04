package api

// Predicción a partir de datos legibles (issue #49, docs/contrato_api_tb2.md §3):
// GET /catalogos y POST /predict/persona. La codificación de la persona vive en
// internal/impacto; aquí solo se aplica el modelo vigente, se calculan los
// factores y se reutilizan la caché, la cola de persistencia y el hub de /predict.

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"sort"
	"time"

	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/almacen"
	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/impacto"
	"github.com/franztoledo/logreg"
)

// numeroFactores es cuántas variables se devuelven en "factores".
const numeroFactores = 5

// peticionPersona es el cuerpo de POST /predict/persona. La edad es un puntero
// para distinguir "no enviada" de 0 (un recién nacido es una edad válida).
type peticionPersona struct {
	Edad              *float64 `json:"edad"`
	Sexo              string   `json:"sexo"`
	Departamento      string   `json:"departamento"`
	Provincia         string   `json:"provincia"`
	Distrito          string   `json:"distrito"`
	Fabricante        string   `json:"fabricante"`
	FechaPrimeraDosis string   `json:"fecha_primera_dosis"`
}

// factorRiesgo es el aporte de una variable a la predicción: peso × valor
// estandarizado. Positivo sube el riesgo; negativo lo baja.
type factorRiesgo struct {
	Variable string  `json:"variable"`
	Etiqueta string  `json:"etiqueta"`
	Aporte   float64 `json:"aporte"`
}

// respuestaPersona extiende la respuesta de /predict con la persona
// normalizada, los factores y el contexto territorial.
type respuestaPersona struct {
	respuestaPrediccion
	Persona  impacto.PersonaNormalizada `json:"persona"`
	Factores []factorRiesgo             `json:"factores"`
	Contexto impacto.ContextoPersona    `json:"contexto"`
}

// eventoPrediccionPersona es el evento "prediccion" del WebSocket cuando la
// predicción vino de /predict/persona (contrato §6).
type eventoPrediccionPersona struct {
	respuestaPrediccion
	Persona impacto.PersonaNormalizada `json:"persona"`
}

// catalogos responde GET /catalogos: territorios en cascada, fabricantes,
// sexos y rango de fechas válidas para POST /predict/persona.
func (s *Servidor) catalogos(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	catalogo, err := impacto.ObtenerCatalogo()
	if err != nil {
		fallo(w, http.StatusInternalServerError, fmt.Sprintf("no se pudo cargar el catálogo: %v", err), inicio)
		return
	}
	responder(w, http.StatusOK, catalogo, inicio)
}

// predecirPersona responde POST /predict/persona. Igual que /predict, la ruta
// no espera nada lento: la persistencia va por la cola y el aviso por el hub.
func (s *Servidor) predecirPersona(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	modelo, ejecucionID := s.modeloActual()
	if modelo == nil {
		fallo(w, http.StatusServiceUnavailable, "no hay un modelo cargado: entrena uno con POST /train", inicio)
		return
	}
	columnas, err := impacto.ColumnasModelo()
	if err != nil {
		fallo(w, http.StatusInternalServerError, fmt.Sprintf("no se pudieron cargar las tablas de codificación: %v", err), inicio)
		return
	}
	if err := modeloCompatible(modelo, columnas); err != nil {
		fallo(w, http.StatusServiceUnavailable, err.Error(), inicio)
		return
	}

	var peticion peticionPersona
	if err := decodificar(w, r, &peticion, false); err != nil {
		fallo(w, http.StatusBadRequest, err.Error(), inicio)
		return
	}
	if peticion.Edad == nil {
		fallo(w, http.StatusBadRequest, `falta el campo "edad"`, inicio)
		return
	}
	codificada, err := impacto.CodificarPersona(impacto.Persona{
		Edad: *peticion.Edad, Sexo: peticion.Sexo, Departamento: peticion.Departamento,
		Provincia: peticion.Provincia, Distrito: peticion.Distrito,
		Fabricante: peticion.Fabricante, FechaPrimeraDosis: peticion.FechaPrimeraDosis,
	})
	var validacion *impacto.ErrorValidacion
	switch {
	case errors.As(err, &validacion):
		fallo(w, http.StatusBadRequest, validacion.Mensaje, inicio)
		return
	case err != nil:
		fallo(w, http.StatusInternalServerError, fmt.Sprintf("no se pudo codificar la persona: %v", err), inicio)
		return
	}

	// Misma clave de caché que /predict: el hash del vector de 50 variables.
	hash := almacen.HashEntrada(codificada.Vector)
	respuesta := respuestaPersona{
		Persona:  codificada.Persona,
		Factores: calcularFactores(modelo, columnas, codificada.Vector),
		Contexto: codificada.Contexto,
	}
	if previa := s.buscarPrevia(r.Context(), hash, ejecucionID); previa != nil {
		respuesta.respuestaPrediccion = respuestaPrediccion{
			Probabilidad: previa.Probabilidad, Clase: previa.Clase, Umbral: previa.Umbral,
			Origen: previa.Origen, EjecucionID: previa.EjecucionID,
		}
		s.responderPersona(w, inicio, respuesta)
		return
	}

	probabilidad, err := modelo.Probabilidad(codificada.Vector)
	if err != nil {
		fallo(w, http.StatusInternalServerError, err.Error(), inicio)
		return
	}
	clase := 0
	if probabilidad >= modelo.Umbral {
		clase = 1
	}
	respuesta.respuestaPrediccion = respuestaPrediccion{
		Probabilidad: probabilidad, Clase: clase, Umbral: modelo.Umbral,
		Origen: almacen.OrigenCalculo, EjecucionID: ejecucionID,
	}
	latencia := s.responderPersona(w, inicio, respuesta)
	s.encolar(almacen.Prediccion{
		EjecucionID: ejecucionID, Entrada: codificada.Vector, HashEntrada: hash,
		Probabilidad: probabilidad, Clase: clase, Umbral: modelo.Umbral,
		LatenciaMs: latencia, Origen: almacen.OrigenCalculo, Fecha: time.Now().UTC(),
	})
}

// responderPersona fija la latencia, responde, registra las métricas y publica
// el evento "prediccion" con la persona. Devuelve la latencia en milisegundos.
func (s *Servidor) responderPersona(w http.ResponseWriter, inicio time.Time, respuesta respuestaPersona) float64 {
	respuesta.LatenciaMs = milisegundos(time.Since(inicio))
	s.latencias.registrar(respuesta.LatenciaMs)
	s.contarOrigen(respuesta.Origen, 1)
	responder(w, http.StatusOK, respuesta, inicio)
	s.hub.publicar("prediccion", eventoPrediccionPersona{
		respuestaPrediccion: respuesta.respuestaPrediccion,
		Persona:             respuesta.Persona,
	})
	return respuesta.LatenciaMs
}

// modeloCompatible comprueba que el modelo vigente espere el vector que arma
// internal/impacto (mismo número de variables y, si las trae, mismos nombres).
func modeloCompatible(modelo *logreg.Modelo, columnas []string) error {
	if modelo.NumVariables() != len(columnas) {
		return fmt.Errorf("el modelo vigente tiene %d variables y /predict/persona necesita %d: entrena uno con POST /train", modelo.NumVariables(), len(columnas))
	}
	if len(modelo.NombresVariables) == 0 {
		return nil
	}
	for indice, nombre := range modelo.NombresVariables {
		if indice >= len(columnas) || nombre != columnas[indice] {
			return fmt.Errorf("el modelo vigente no usa el orden de variables de data/modelo/columnas.json (variable %d: %q)", indice+1, nombre)
		}
	}
	return nil
}

// calcularFactores devuelve las variables con mayor |peso × valor
// estandarizado|, con signo. El valor se estandariza con el escalador del
// propio modelo (el mismo que usa Probabilidad); sin escalador se usa tal cual.
func calcularFactores(modelo *logreg.Modelo, columnas []string, vector []float64) []factorRiesgo {
	escalador := modelo.Escalador
	if escalador != nil && (len(escalador.Medias) != len(vector) || len(escalador.Desviaciones) != len(vector)) {
		escalador = nil
	}
	factores := make([]factorRiesgo, len(vector))
	for indice, valor := range vector {
		if escalador != nil {
			valor = (valor - escalador.Medias[indice]) / escalador.Desviaciones[indice]
		}
		factores[indice] = factorRiesgo{
			Variable: columnas[indice],
			Etiqueta: impacto.EtiquetaVariable(columnas[indice]),
			Aporte:   modelo.Pesos[indice] * valor,
		}
	}
	// Orden estable: ante empates se conserva el orden de las columnas.
	sort.SliceStable(factores, func(i, j int) bool {
		return math.Abs(factores[i].Aporte) > math.Abs(factores[j].Aporte)
	})
	if len(factores) > numeroFactores {
		factores = factores[:numeroFactores]
	}
	for indice := range factores {
		factores[indice].Aporte = math.Round(factores[indice].Aporte*1e4) / 1e4
	}
	return factores
}
