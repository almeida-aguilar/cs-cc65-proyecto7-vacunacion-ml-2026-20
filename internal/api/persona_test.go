package api

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/almacen"
	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/impacto"
	"github.com/franztoledo/logreg"
)

// cuerpoP1 es la persona de docs/ejemplos/prueba-p1.json en datos legibles.
const cuerpoP1 = `{"edad": 48, "sexo": "FEMENINO", "departamento": "CAJAMARCA", "provincia": "CUTERVO",
	"distrito": "QUEROCOTILLO", "fabricante": "DESCONOCIDO", "fecha_primera_dosis": "2022-01-28"}`

// cuerpoContrato es la petición de ejemplo del contrato (§3).
const cuerpoContrato = `{"edad": 34, "sexo": "FEMENINO", "departamento": "LORETO",
	"provincia": "DATEM DEL MARANON", "distrito": "CAHUAPANAS",
	"fabricante": "SINOPHARM", "fecha_primera_dosis": "2021-09-14"}`

// modeloPersona crea un modelo de 50 variables con escalador, en el orden de
// columnas.json: te_distrito y zona_rural suben el riesgo, la edad lo baja.
func modeloPersona(t *testing.T) *logreg.Modelo {
	t.Helper()
	columnas, err := impacto.ColumnasModelo()
	if err != nil {
		t.Fatal(err)
	}
	modelo := logreg.NuevoModelo(len(columnas))
	modelo.Escalador = &logreg.Escalador{Medias: make([]float64, len(columnas)), Desviaciones: make([]float64, len(columnas))}
	for indice, columna := range columnas {
		modelo.Escalador.Desviaciones[indice] = 1
		modelo.Pesos[indice] = 0.01 * float64(indice%7)
		switch columna {
		case "te_distrito":
			modelo.Pesos[indice], modelo.Escalador.Medias[indice], modelo.Escalador.Desviaciones[indice] = 0.9, 0.066, 0.03
		case "zona_rural":
			modelo.Pesos[indice] = 0.4
		case "edad":
			modelo.Pesos[indice], modelo.Escalador.Medias[indice], modelo.Escalador.Desviaciones[indice] = -0.5, 40, 20
		}
	}
	modelo.Sesgo = -1
	modelo.Umbral = 0.48
	modelo.NombresVariables = columnas
	return modelo
}

func servidorPersona(t *testing.T, opciones Opciones) *Servidor {
	t.Helper()
	if opciones.Log == nil {
		opciones.Log = silencio
	}
	opciones.SecretoJWT = []byte(secretoDePrueba)
	servidor, err := NuevoServidor(opciones)
	if err != nil {
		t.Fatalf("NuevoServidor: %v", err)
	}
	servidor.FijarModelo(modeloPersona(t), "ej-persona")
	return servidor
}

func decodificarPersona(t *testing.T, respuesta *httptest.ResponseRecorder) respuestaPersona {
	t.Helper()
	if respuesta.Code != http.StatusOK {
		t.Fatalf("estado %d: %s", respuesta.Code, respuesta.Body.String())
	}
	var cuerpo respuestaPersona
	if err := json.Unmarshal(respuesta.Body.Bytes(), &cuerpo); err != nil {
		t.Fatalf("respuesta no es JSON: %v", err)
	}
	return cuerpo
}

func TestCatalogos(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, false, nil)
	defer servidor.Cerrar()

	if sinToken := peticionConToken(t, servidor, "GET", "/catalogos", "", ""); sinToken.Code != http.StatusUnauthorized {
		t.Errorf("sin token: estado %d, se esperaba 401", sinToken.Code)
	}
	respuesta := peticionConToken(t, servidor, "GET", "/catalogos", "", tokenDePrueba(t, servidor, almacen.RolAnalista))
	if respuesta.Code != http.StatusOK {
		t.Fatalf("estado %d: %s", respuesta.Code, respuesta.Body.String())
	}
	var catalogo impacto.Catalogo
	if err := json.Unmarshal(respuesta.Body.Bytes(), &catalogo); err != nil {
		t.Fatal(err)
	}
	distritos := 0
	for _, departamento := range catalogo.Departamentos {
		for _, provincia := range departamento.Provincias {
			distritos += len(provincia.Distritos)
		}
	}
	if len(catalogo.Departamentos) != 25 || distritos != 1885 || len(catalogo.Fabricantes) != 6 {
		t.Errorf("catálogo incompleto: %d departamentos, %d distritos, fabricantes %v", len(catalogo.Departamentos), distritos, catalogo.Fabricantes)
	}
	// Campos con los nombres del contrato.
	for _, campo := range []string{`"departamentos"`, `"provincias"`, `"distritos"`, `"etiqueta"`, `"zona_rural"`,
		`"pct_rural"`, `"fabricantes"`, `"sexos"`, `"fecha_inicio_campana"`, `"fecha_corte"`, `"Datem del Marañón"`} {
		if !strings.Contains(respuesta.Body.String(), campo) {
			t.Errorf("el catálogo no contiene %s", campo)
		}
	}
}

func TestPredecirPersonaSinModeloOIncompatible(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, false, nil)
	defer servidor.Cerrar()
	if respuesta := peticion(t, servidor, "POST", "/predict/persona", cuerpoP1); respuesta.Code != http.StatusServiceUnavailable {
		t.Errorf("sin modelo: estado %d, se esperaba 503", respuesta.Code)
	}
	modelo := logreg.NuevoModelo(2)
	servidor.FijarModelo(modelo, "ej-2")
	respuesta := peticion(t, servidor, "POST", "/predict/persona", cuerpoP1)
	if respuesta.Code != http.StatusServiceUnavailable || !strings.Contains(mensajeDeError(t, respuesta), "50") {
		t.Errorf("modelo de 2 variables: estado %d (%s), se esperaba 503", respuesta.Code, respuesta.Body.String())
	}
}

func TestPredecirPersonaCalculaYPersiste(t *testing.T) {
	repo := almacen.NuevaMemoria()
	servidor := servidorPersona(t, Opciones{Repo: repo})
	modelo, _ := servidor.modeloActual()

	respuesta := peticionConToken(t, servidor, "POST", "/predict/persona", cuerpoP1, tokenDePrueba(t, servidor, almacen.RolAnalista))
	cuerpo := decodificarPersona(t, respuesta)
	servidor.Cerrar() // vacía la cola de persistencia

	codificada, err := impacto.CodificarPersona(impacto.Persona{Edad: 48, Sexo: "FEMENINO", Departamento: "CAJAMARCA",
		Provincia: "CUTERVO", Distrito: "QUEROCOTILLO", Fabricante: "DESCONOCIDO", FechaPrimeraDosis: "2022-01-28"})
	if err != nil {
		t.Fatal(err)
	}
	esperada, _ := modelo.Probabilidad(codificada.Vector)
	if math.Abs(cuerpo.Probabilidad-esperada) > 1e-12 || cuerpo.Origen != almacen.OrigenCalculo || cuerpo.EjecucionID != "ej-persona" {
		t.Errorf("respuesta inesperada: %+v (probabilidad esperada %v)", cuerpo.respuestaPrediccion, esperada)
	}
	if (cuerpo.Clase == 1) != (cuerpo.Probabilidad >= 0.48) || cuerpo.Umbral != 0.48 {
		t.Errorf("clase %d inconsistente con probabilidad %v y umbral %v", cuerpo.Clase, cuerpo.Probabilidad, cuerpo.Umbral)
	}
	if cuerpo.Persona.GrupoEtario != "40-49" || !cuerpo.Persona.ZonaRural || cuerpo.Persona.Distrito != "QUEROCOTILLO" {
		t.Errorf("persona inesperada: %+v", cuerpo.Persona)
	}
	if cuerpo.Contexto.Distrito.RankingNacional < 1 || cuerpo.Contexto.Provincia.Personas <= 0 || cuerpo.Contexto.Nacional.Tasa != 0.0659 {
		t.Errorf("contexto inesperado: %+v", cuerpo.Contexto)
	}
	// En Windows el reloj puede dar 0 ms para respuestas tan rápidas.
	if respuesta.Header().Get("X-Latencia-ms") == "" || cuerpo.LatenciaMs < 0 {
		t.Errorf("falta la latencia: cabecera %q, cuerpo %v", respuesta.Header().Get("X-Latencia-ms"), cuerpo.LatenciaMs)
	}

	guardadas, _ := repo.UltimasPredicciones(context.Background(), 0)
	if len(guardadas) != 1 || guardadas[0].HashEntrada != almacen.HashEntrada(codificada.Vector) {
		t.Errorf("se esperaba 1 predicción guardada con el hash del vector, hay %d", len(guardadas))
	}
}

func TestFactoresDePersona(t *testing.T) {
	servidor := servidorPersona(t, Opciones{})
	defer servidor.Cerrar()
	cuerpo := decodificarPersona(t, peticion(t, servidor, "POST", "/predict/persona", cuerpoContrato))

	if len(cuerpo.Factores) != numeroFactores {
		t.Fatalf("se esperaban %d factores, llegaron %d", numeroFactores, len(cuerpo.Factores))
	}
	for indice, factor := range cuerpo.Factores {
		if factor.Etiqueta == "" || factor.Etiqueta == factor.Variable {
			t.Errorf("factor sin etiqueta legible: %+v", factor)
		}
		if indice > 0 && math.Abs(factor.Aporte) > math.Abs(cuerpo.Factores[indice-1].Aporte) {
			t.Errorf("factores no ordenados por |aporte|: %+v", cuerpo.Factores)
		}
	}
	// Cahuapanas tiene una tasa muy alta: te_distrito domina y sube el riesgo.
	if primero := cuerpo.Factores[0]; primero.Variable != "te_distrito" || primero.Aporte <= 0 || primero.Etiqueta != "Tasa histórica del distrito" {
		t.Errorf("se esperaba te_distrito como primer factor positivo, llegó %+v", primero)
	}
	if cuerpo.Persona.Provincia != "DATEM DEL MARANON" || cuerpo.Persona.GrupoEtario != "30-39" || !cuerpo.Persona.ZonaRural {
		t.Errorf("persona inesperada: %+v", cuerpo.Persona)
	}
}

func TestPredecirPersonaValidacion(t *testing.T) {
	servidor := servidorPersona(t, Opciones{})
	defer servidor.Cerrar()
	casos := []struct {
		nombre, cuerpo, mensaje string
	}{
		{"JSON inválido", `{"edad":`, "JSON"},
		{"sin edad", `{"sexo":"FEMENINO","departamento":"CAJAMARCA","provincia":"CUTERVO","distrito":"QUEROCOTILLO","fabricante":"PFIZER","fecha_primera_dosis":"2022-01-28"}`, "edad"},
		{"edad fuera de rango", strings.Replace(cuerpoP1, `"edad": 48`, `"edad": 111`, 1), "edad"},
		{"departamento inexistente", strings.Replace(cuerpoP1, `"CAJAMARCA"`, `"GOTHAM"`, 1), "departamento"},
		{"provincia de otro departamento", strings.Replace(cuerpoP1, `"CUTERVO"`, `"DATEM DEL MARANON"`, 1), "no pertenece"},
		{"distrito inexistente", strings.Replace(cuerpoP1, `"QUEROCOTILLO"`, `"MIRAFLORES"`, 1), "distrito"},
		{"fecha mal formada", strings.Replace(cuerpoP1, `"2022-01-28"`, `"28-01-2022"`, 1), "AAAA-MM-DD"},
		{"fecha fuera de rango", strings.Replace(cuerpoP1, `"2022-01-28"`, `"2026-01-01"`, 1), "2025-11-30"},
		{"sexo inválido", strings.Replace(cuerpoP1, `"FEMENINO"`, `"OTRO"`, 1), "sexo"},
		{"fabricante inválido", strings.Replace(cuerpoP1, `"DESCONOCIDO"`, `"SPUTNIK"`, 1), "fabricante"},
	}
	for _, caso := range casos {
		respuesta := peticion(t, servidor, "POST", "/predict/persona", caso.cuerpo)
		if respuesta.Code != http.StatusBadRequest {
			t.Errorf("%s: estado %d, se esperaba 400 (%s)", caso.nombre, respuesta.Code, respuesta.Body.String())
			continue
		}
		if mensaje := mensajeDeError(t, respuesta); !strings.Contains(mensaje, caso.mensaje) {
			t.Errorf("%s: mensaje %q no menciona %q", caso.nombre, mensaje, caso.mensaje)
		}
	}
}

func TestPredecirPersonaAccesoPorRol(t *testing.T) {
	servidor := servidorPersona(t, Opciones{})
	defer servidor.Cerrar()
	if respuesta := peticionConToken(t, servidor, "POST", "/predict/persona", cuerpoP1, ""); respuesta.Code != http.StatusUnauthorized {
		t.Errorf("sin token: estado %d, se esperaba 401", respuesta.Code)
	}
	if respuesta := peticionConToken(t, servidor, "POST", "/predict/persona", cuerpoP1, "token.no.valido"); respuesta.Code != http.StatusUnauthorized {
		t.Errorf("token inválido: estado %d, se esperaba 401", respuesta.Code)
	}
	for _, rol := range []string{almacen.RolAnalista, almacen.RolAdmin} {
		if respuesta := peticionConToken(t, servidor, "POST", "/predict/persona", cuerpoP1, tokenDePrueba(t, servidor, rol)); respuesta.Code != http.StatusOK {
			t.Errorf("rol %s: estado %d", rol, respuesta.Code)
		}
	}
}

func TestPredecirPersonaUsaLaCache(t *testing.T) {
	cache := &cacheFalsa{datos: map[string]*almacen.Prediccion{}}
	primero := servidorPersona(t, Opciones{Cache: cache})
	calculada := decodificarPersona(t, peticion(t, primero, "POST", "/predict/persona", cuerpoP1))
	primero.Cerrar() // la cola guarda la predicción en la caché
	if calculada.Origen != almacen.OrigenCalculo {
		t.Fatalf("la primera respuesta debía calcularse, origen %q", calculada.Origen)
	}

	segundo := servidorPersona(t, Opciones{Cache: cache})
	defer segundo.Cerrar()
	// Misma persona escrita con etiquetas: mismo vector, misma clave de caché.
	legible := `{"edad": 48, "sexo": "femenino", "departamento": "Cajamarca", "provincia": "Cutervo",
		"distrito": "Querocotillo", "fabricante": "Desconocido", "fecha_primera_dosis": "2022-01-28"}`
	servida := decodificarPersona(t, peticion(t, segundo, "POST", "/predict/persona", legible))
	if servida.Origen != almacen.OrigenCache || servida.Probabilidad != calculada.Probabilidad {
		t.Errorf("se esperaba un acierto de caché, llegó %+v", servida.respuestaPrediccion)
	}
	if len(servida.Factores) != numeroFactores || servida.Contexto.Distrito.Personas == 0 {
		t.Errorf("la respuesta de caché debe traer factores y contexto: %+v", servida)
	}
	// /predict con el mismo vector comparte la entrada de caché.
	vector, _ := json.Marshal(map[string][]float64{"entrada": vectorP1(t)})
	if respuesta := peticion(t, segundo, "POST", "/predict", string(vector)); origenDe(t, respuesta) != almacen.OrigenCache {
		t.Errorf("/predict con el mismo vector debía salir de la caché")
	}
}

func vectorP1(t *testing.T) []float64 {
	t.Helper()
	codificada, err := impacto.CodificarPersona(impacto.Persona{Edad: 48, Sexo: "FEMENINO", Departamento: "CAJAMARCA",
		Provincia: "CUTERVO", Distrito: "QUEROCOTILLO", Fabricante: "DESCONOCIDO", FechaPrimeraDosis: "2022-01-28"})
	if err != nil {
		t.Fatal(err)
	}
	return codificada.Vector
}

func TestPredecirPersonaAvisaPorWebSocket(t *testing.T) {
	servidor := servidorPersona(t, Opciones{})
	defer servidor.Cerrar()
	web := httptest.NewServer(servidor.Handler())
	defer web.Close()

	cliente := abrirWebSocket(t, servidor, web)
	defer cliente.Close()
	_ = cliente.SetReadDeadline(time.Now().Add(5 * time.Second))
	var saludo evento
	if err := cliente.ReadJSON(&saludo); err != nil || saludo.Tipo != "conectado" {
		t.Fatalf("se esperaba el evento conectado, llegó %+v (%v)", saludo, err)
	}
	respuesta := enviarPost(t, web.URL+"/predict/persona", tokenDePrueba(t, servidor, almacen.RolAnalista), cuerpoContrato)
	respuesta.Body.Close()

	var mensaje struct {
		Tipo  string `json:"tipo"`
		Datos struct {
			Probabilidad float64                    `json:"probabilidad"`
			Origen       string                     `json:"origen"`
			Persona      impacto.PersonaNormalizada `json:"persona"`
		} `json:"datos"`
	}
	if err := cliente.ReadJSON(&mensaje); err != nil || mensaje.Tipo != "prediccion" {
		t.Fatalf("se esperaba el evento prediccion, llegó %+v (%v)", mensaje, err)
	}
	if mensaje.Datos.Persona.Distrito != "CAHUAPANAS" || mensaje.Datos.Origen != almacen.OrigenCalculo || mensaje.Datos.Probabilidad <= 0 {
		t.Errorf("el evento no trae la persona: %+v", mensaje.Datos)
	}
}

// Muchas peticiones a la vez (go test -race): todas responden igual.
func TestPrediccionesDePersonaConcurrentes(t *testing.T) {
	servidor := servidorPersona(t, Opciones{})
	defer servidor.Cerrar()
	referencia := decodificarPersona(t, peticion(t, servidor, "POST", "/predict/persona", cuerpoP1))
	token := tokenDePrueba(t, servidor, almacen.RolAnalista)

	var grupo sync.WaitGroup
	errores := make(chan string, 64)
	for trabajador := range 8 {
		grupo.Add(1)
		go func() {
			defer grupo.Done()
			for range 20 {
				cuerpo := cuerpoP1
				if trabajador%2 == 1 {
					cuerpo = cuerpoContrato
				}
				respuesta := peticionConToken(t, servidor, "POST", "/predict/persona", cuerpo, token)
				if respuesta.Code != http.StatusOK {
					errores <- fmt.Sprintf("estado %d", respuesta.Code)
					return
				}
				var obtenida respuestaPersona
				_ = json.Unmarshal(respuesta.Body.Bytes(), &obtenida)
				if trabajador%2 == 0 && obtenida.Probabilidad != referencia.Probabilidad {
					errores <- "probabilidad distinta entre goroutines"
					return
				}
			}
		}()
	}
	grupo.Wait()
	close(errores)
	for mensaje := range errores {
		t.Error(mensaje)
	}
}
