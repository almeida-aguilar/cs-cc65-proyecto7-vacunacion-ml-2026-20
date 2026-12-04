package api

import (
	"encoding/json"
	"net/http"
	"testing"

	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/almacen"
)

func TestImpactoResumen(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, false, nil)
	defer servidor.Cerrar()

	respuesta := peticionConToken(t, servidor, "GET", "/impacto/resumen", "", tokenDePrueba(t, servidor, almacen.RolAnalista))
	if respuesta.Code != http.StatusOK {
		t.Fatalf("estado %d: %s", respuesta.Code, respuesta.Body.String())
	}
	var resumen map[string]any
	if err := json.Unmarshal(respuesta.Body.Bytes(), &resumen); err != nil {
		t.Fatalf("JSON inválido: %v", err)
	}
	for _, campo := range []string{"personas", "desertores", "tasa", "rural", "urbana", "riesgo_relativo",
		"diferencia_pp", "ic95_pp", "modelo_referencia", "por_edad_zona", "por_fabricante", "por_trimestre"} {
		if _, ok := resumen[campo]; !ok {
			t.Errorf("falta el campo %q del contrato", campo)
		}
	}
	if respuesta.Header().Get("X-Latencia-ms") == "" {
		t.Error("falta la cabecera X-Latencia-ms")
	}
}

func TestImpactoTerritorios(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, false, nil)
	defer servidor.Cerrar()
	analista := tokenDePrueba(t, servidor, almacen.RolAnalista)

	respuesta := peticionConToken(t, servidor, "GET",
		"/impacto/territorios?nivel=provincia&zona=rural&orden=por_recuperar&limite=3", "", analista)
	if respuesta.Code != http.StatusOK {
		t.Fatalf("estado %d: %s", respuesta.Code, respuesta.Body.String())
	}
	var cuerpo struct {
		Nivel            string           `json:"nivel"`
		PromedioNacional float64          `json:"promedio_nacional"`
		Items            []map[string]any `json:"items"`
	}
	if err := json.Unmarshal(respuesta.Body.Bytes(), &cuerpo); err != nil {
		t.Fatalf("JSON inválido: %v", err)
	}
	if cuerpo.Nivel != "provincia" || cuerpo.PromedioNacional != 0.0659 || len(cuerpo.Items) != 3 {
		t.Fatalf("respuesta inesperada: %+v", cuerpo)
	}
	primero := cuerpo.Items[0]
	for _, campo := range []string{"departamento", "provincia", "distrito", "etiqueta", "personas", "desertores",
		"tasa", "zona_rural", "pct_rural", "por_recuperar", "prioridad"} {
		if _, ok := primero[campo]; !ok {
			t.Errorf("falta el campo %q del contrato", campo)
		}
	}
	if primero["provincia"] != "SATIPO" || primero["distrito"] != nil || primero["prioridad"] != "alta" {
		t.Errorf("primera provincia rural por recuperar inesperada: %v", primero)
	}

	for _, query := range []string{"", "?nivel=pais", "?nivel=distrito&limite=5000", "?nivel=provincia&departamento=ATLANTIDA"} {
		respuesta := peticionConToken(t, servidor, "GET", "/impacto/territorios"+query, "", analista)
		if respuesta.Code != http.StatusBadRequest {
			t.Errorf("%q: estado %d, se esperaba 400", query, respuesta.Code)
		}
		if mensaje := mensajeDeError(t, respuesta); mensaje == "" {
			t.Errorf("%q: falta el mensaje de error", query)
		}
	}
}
