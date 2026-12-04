package api

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/almacen"
)

// sembrarEjecuciones guarda tres ejecuciones (la más reciente al final) y dos
// métricas de la segunda.
func sembrarEjecuciones(t *testing.T, repo *almacen.Memoria) []*almacen.Ejecucion {
	t.Helper()
	ctx := context.Background()
	base := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	var ejecuciones []*almacen.Ejecucion
	for indice := 0; indice < 3; indice++ {
		ejecucion := &almacen.Ejecucion{Estado: almacen.EstadoTerminada, Nodos: 2, Inicio: base.Add(time.Duration(indice) * time.Hour)}
		if err := repo.InsertarEjecucion(ctx, ejecucion); err != nil {
			t.Fatal(err)
		}
		ejecuciones = append(ejecuciones, ejecucion)
	}
	for _, epoca := range []int{2, 1} {
		metrica := &almacen.Metrica{EjecucionID: ejecuciones[1].ID, Epoca: epoca, Perdida: 0.3 / float64(epoca)}
		if err := repo.InsertarMetrica(ctx, metrica); err != nil {
			t.Fatal(err)
		}
	}
	return ejecuciones
}

func TestListarEjecuciones(t *testing.T) {
	servidor, repo := nuevoServidorDePrueba(t, false, nil)
	defer servidor.Cerrar()

	vacia := peticion(t, servidor, "GET", "/ejecuciones", "")
	if vacia.Code != http.StatusOK || vacia.Body.String() != "{\"items\":[]}\n" {
		t.Errorf("sin ejecuciones: %d %q, se esperaba items vacío", vacia.Code, vacia.Body.String())
	}

	ejecuciones := sembrarEjecuciones(t, repo)
	respuesta := peticion(t, servidor, "GET", "/ejecuciones?limite=2", "")
	if respuesta.Code != http.StatusOK {
		t.Fatalf("estado %d: %s", respuesta.Code, respuesta.Body.String())
	}
	var lista listaEjecuciones
	if err := json.Unmarshal(respuesta.Body.Bytes(), &lista); err != nil {
		t.Fatalf("JSON inválido: %v", err)
	}
	if len(lista.Items) != 2 || lista.Items[0].ID != ejecuciones[2].ID || lista.Items[1].ID != ejecuciones[1].ID {
		t.Errorf("se esperaban las 2 más recientes primero: %+v", lista.Items)
	}

	for _, limite := range []string{"0", "101", "abc"} {
		if respuesta := peticion(t, servidor, "GET", "/ejecuciones?limite="+limite, ""); respuesta.Code != http.StatusBadRequest {
			t.Errorf("limite=%s: estado %d, se esperaba 400", limite, respuesta.Code)
		}
	}
}

func TestEjecucionYSusMetricas(t *testing.T) {
	servidor, repo := nuevoServidorDePrueba(t, false, nil)
	defer servidor.Cerrar()
	ejecuciones := sembrarEjecuciones(t, repo)

	respuesta := peticion(t, servidor, "GET", "/ejecuciones/"+ejecuciones[1].ID, "")
	var ejecucion almacen.Ejecucion
	if respuesta.Code != http.StatusOK || json.Unmarshal(respuesta.Body.Bytes(), &ejecucion) != nil || ejecucion.ID != ejecuciones[1].ID {
		t.Errorf("GET /ejecuciones/{id}: %d %s", respuesta.Code, respuesta.Body.String())
	}

	respuesta = peticion(t, servidor, "GET", "/ejecuciones/"+ejecuciones[1].ID+"/metricas", "")
	if respuesta.Code != http.StatusOK {
		t.Fatalf("estado %d: %s", respuesta.Code, respuesta.Body.String())
	}
	var conMetricas ejecucionConMetricas
	if err := json.Unmarshal(respuesta.Body.Bytes(), &conMetricas); err != nil {
		t.Fatalf("JSON inválido: %v", err)
	}
	if conMetricas.Ejecucion == nil || conMetricas.Ejecucion.ID != ejecuciones[1].ID ||
		len(conMetricas.Metricas) != 2 || conMetricas.Metricas[0].Epoca != 1 {
		t.Errorf("respuesta inesperada: %+v", conMetricas)
	}

	sinMetricas := peticion(t, servidor, "GET", "/ejecuciones/"+ejecuciones[0].ID+"/metricas", "")
	var vacia map[string]json.RawMessage
	if err := json.Unmarshal(sinMetricas.Body.Bytes(), &vacia); err != nil || string(vacia["metricas"]) != "[]" {
		t.Errorf("sin métricas se esperaba \"metricas\": [], llegó %s", sinMetricas.Body.String())
	}

	for _, ruta := range []string{"/ejecuciones/no-existe", "/ejecuciones/no-existe/metricas"} {
		if respuesta := peticion(t, servidor, "GET", ruta, ""); respuesta.Code != http.StatusNotFound {
			t.Errorf("%s: estado %d, se esperaba 404", ruta, respuesta.Code)
		}
	}
}

func TestListarPredicciones(t *testing.T) {
	servidor, repo := nuevoServidorDePrueba(t, true, nil)
	defer servidor.Cerrar()
	ctx := context.Background()
	base := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	for indice := 0; indice < 5; indice++ {
		prediccion := &almacen.Prediccion{Probabilidad: float64(indice) / 10, Fecha: base.Add(time.Duration(indice) * time.Minute)}
		if err := repo.InsertarPrediccion(ctx, prediccion); err != nil {
			t.Fatal(err)
		}
	}

	analista := tokenDePrueba(t, servidor, almacen.RolAnalista)
	respuesta := peticionConToken(t, servidor, "GET", "/predicciones?limite=3", "", analista)
	if respuesta.Code != http.StatusOK {
		t.Fatalf("estado %d: %s", respuesta.Code, respuesta.Body.String())
	}
	var lista listaPredicciones
	if err := json.Unmarshal(respuesta.Body.Bytes(), &lista); err != nil {
		t.Fatalf("JSON inválido: %v", err)
	}
	if len(lista.Items) != 3 || lista.Items[0].Probabilidad != 0.4 || lista.Items[2].Probabilidad != 0.2 {
		t.Errorf("se esperaban las 3 más recientes primero: %+v", lista.Items)
	}
	if respuesta := peticionConToken(t, servidor, "GET", "/predicciones?limite=201", "", analista); respuesta.Code != http.StatusBadRequest {
		t.Errorf("limite=201: estado %d, se esperaba 400", respuesta.Code)
	}
}

// Las rutas nuevas respetan la tabla de roles del contrato.
func TestRolesDeLasRutasNuevas(t *testing.T) {
	servidor, repo := nuevoServidorDePrueba(t, false, nil)
	defer servidor.Cerrar()
	id := sembrarEjecuciones(t, repo)[0].ID
	analista := tokenDePrueba(t, servidor, almacen.RolAnalista)
	admin := tokenDePrueba(t, servidor, almacen.RolAdmin)

	casos := []struct {
		ruta           string
		estadoAnalista int
		estadoAdmin    int
	}{
		{"/impacto/resumen", 200, 200},
		{"/impacto/territorios?nivel=departamento", 200, 200},
		{"/predicciones", 200, 200},
		{"/ejecuciones", 403, 200},
		{"/ejecuciones/" + id, 403, 200},
		{"/ejecuciones/" + id + "/metricas", 403, 200},
		{"/admin/logs", 403, 200},
		{"/admin/escalamiento", 403, 200},
		{"/metrics", 403, 200},
	}
	for _, caso := range casos {
		if respuesta := peticionConToken(t, servidor, "GET", caso.ruta, "", ""); respuesta.Code != http.StatusUnauthorized {
			t.Errorf("%s sin token: estado %d, se esperaba 401", caso.ruta, respuesta.Code)
		}
		if respuesta := peticionConToken(t, servidor, "GET", caso.ruta, "", analista); respuesta.Code != caso.estadoAnalista {
			t.Errorf("%s como analista: estado %d, se esperaba %d", caso.ruta, respuesta.Code, caso.estadoAnalista)
		}
		if respuesta := peticionConToken(t, servidor, "GET", caso.ruta, "", admin); respuesta.Code != caso.estadoAdmin {
			t.Errorf("%s como admin: estado %d, se esperaba %d", caso.ruta, respuesta.Code, caso.estadoAdmin)
		}
	}
}
