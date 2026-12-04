package impacto

import (
	"encoding/json"
	"errors"
	"math"
	"os"
	"sync"
	"testing"
)

// personaP1 es la persona de docs/ejemplos/prueba-p1.json (ver
// docs/datos_impacto.md): Cajamarca / Cutervo / Querocotillo, mujer de 48
// años, fabricante desconocido, 1.ª dosis el 2022-01-28.
var personaP1 = Persona{
	Edad: 48, Sexo: "FEMENINO", Departamento: "CAJAMARCA", Provincia: "CUTERVO",
	Distrito: "QUEROCOTILLO", Fabricante: "DESCONOCIDO", FechaPrimeraDosis: "2022-01-28",
}

func codificarSinError(t *testing.T, persona Persona) *PersonaCodificada {
	t.Helper()
	codificada, err := CodificarPersona(persona)
	if err != nil {
		t.Fatalf("CodificarPersona(%+v): %v", persona, err)
	}
	return codificada
}

func TestLasTablasCargan(t *testing.T) {
	if err := CargarCodificacion(); err != nil {
		t.Fatalf("las tablas embebidas no son válidas: %v", err)
	}
	columnas, err := ColumnasModelo()
	if err != nil || len(columnas) != 50 {
		t.Fatalf("se esperaban 50 columnas, llegaron %d (%v)", len(columnas), err)
	}
}

// El vector de prueba-p1 coincide con el de docs/ejemplos (redondeado) y con
// los valores exactos de codificacion.json.
func TestVectorDePruebaP1(t *testing.T) {
	contenido, err := os.ReadFile("../../docs/ejemplos/prueba-p1.json")
	if err != nil {
		t.Fatalf("no se pudo leer docs/ejemplos/prueba-p1.json: %v", err)
	}
	var esperado struct {
		Entrada []float64 `json:"entrada"`
	}
	if err := json.Unmarshal(contenido, &esperado); err != nil {
		t.Fatal(err)
	}
	codificada := codificarSinError(t, personaP1)
	if len(codificada.Vector) != len(esperado.Entrada) {
		t.Fatalf("el vector tiene %d variables, se esperaban %d", len(codificada.Vector), len(esperado.Entrada))
	}
	columnas, _ := ColumnasModelo()
	for indice, valor := range codificada.Vector {
		// El ejemplo está redondeado (pct_rural_provincia a 1 decimal).
		if math.Abs(valor-esperado.Entrada[indice]) > 0.005 {
			t.Errorf("%s = %v, el ejemplo tiene %v", columnas[indice], valor, esperado.Entrada[indice])
		}
	}

	enero := 1.0 // mismo orden de operaciones que Python: 2·π·mes/12
	exactos := map[string]float64{
		"edad": 48, "dias_desde_inicio": 353, "te_provincia": 0.06155423821532746,
		"te_distrito": 0.09179128297122108, "pct_rural_provincia": 0.8018770242621539,
		"zona_rural": 1, "sexo_masculino": 0, "edad_imputada": 0,
		"mes_sin": math.Sin(2 * math.Pi * enero / 12), "mes_cos": math.Cos(2 * math.Pi * enero / 12),
		"ge_40-49": 1, "fab_DESCONOCIDO": 1, "dep_CAJAMARCA": 1,
	}
	unos := 0
	for indice, columna := range columnas {
		valor := codificada.Vector[indice]
		if exacto, ok := exactos[columna]; ok && valor != exacto {
			t.Errorf("%s = %v, se esperaba exactamente %v", columna, valor, exacto)
		}
		if columna[:3] == "ge_" || columna[:4] == "fab_" || columna[:4] == "dep_" {
			unos += int(valor)
		}
	}
	if unos != 3 {
		t.Errorf("debía haber exactamente 3 indicadoras en 1 (grupo, fabricante, departamento), hay %d", unos)
	}

	persona := codificada.Persona
	if persona.GrupoEtario != "40-49" || !persona.ZonaRural || persona.Fabricante != "DESCONOCIDO" {
		t.Errorf("persona normalizada inesperada: %+v", persona)
	}
	if codificada.Contexto.Distrito.RankingNacional < 1 || codificada.Contexto.Distrito.Personas <= 0 {
		t.Errorf("contexto del distrito incompleto: %+v", codificada.Contexto.Distrito)
	}
	if codificada.Contexto.Nacional.Tasa != 0.0659 {
		t.Errorf("tasa nacional %v, se esperaba 0.0659", codificada.Contexto.Nacional.Tasa)
	}
}

// Mayúsculas, tildes y espacios no cambian el resultado.
func TestNormalizacionDeNombres(t *testing.T) {
	if got := NormalizarTerritorio("  Datem   del Marañón "); got != "DATEM DEL MARANON" {
		t.Errorf("NormalizarTerritorio = %q", got)
	}
	base := codificarSinError(t, Persona{Edad: 34, Sexo: "FEMENINO", Departamento: "LORETO",
		Provincia: "DATEM DEL MARANON", Distrito: "CAHUAPANAS", Fabricante: "SINOPHARM", FechaPrimeraDosis: "2021-09-14"})
	legible := codificarSinError(t, Persona{Edad: 34, Sexo: "femenino", Departamento: "Loreto",
		Provincia: "Datem del Marañón", Distrito: "Cahuapanas", Fabricante: "Sinopharm", FechaPrimeraDosis: "2021-09-14"})
	for indice := range base.Vector {
		if base.Vector[indice] != legible.Vector[indice] {
			t.Fatalf("la variable %d cambió al normalizar: %v vs %v", indice, base.Vector[indice], legible.Vector[indice])
		}
	}
	if legible.Persona.Provincia != "DATEM DEL MARANON" || legible.Persona.GrupoEtario != "30-39" {
		t.Errorf("persona normalizada inesperada: %+v", legible.Persona)
	}
}

func TestBordesDeEdadYFecha(t *testing.T) {
	casos := []struct {
		edad  float64
		fecha string
		grupo string
		dias  float64
	}{
		{0, "2021-02-09", "0-4", 0},
		{4.9, "2021-02-10", "0-4", 1},
		{5, "2025-11-30", "5-11", 1755},
		{110, "2021-12-31", "70+", 325},
	}
	columnas, _ := ColumnasModelo()
	for _, caso := range casos {
		persona := personaP1
		persona.Edad, persona.FechaPrimeraDosis = caso.edad, caso.fecha
		codificada := codificarSinError(t, persona)
		if codificada.Persona.GrupoEtario != caso.grupo {
			t.Errorf("edad %v: grupo %q, se esperaba %q", caso.edad, codificada.Persona.GrupoEtario, caso.grupo)
		}
		for indice, columna := range columnas {
			if columna == "dias_desde_inicio" && codificada.Vector[indice] != caso.dias {
				t.Errorf("%s: dias_desde_inicio = %v, se esperaba %v", caso.fecha, codificada.Vector[indice], caso.dias)
			}
		}
	}
}

func TestErroresDeValidacion(t *testing.T) {
	casos := []struct {
		nombre  string
		cambiar func(*Persona)
		campo   string
	}{
		{"departamento inexistente", func(p *Persona) { p.Departamento = "ATLANTIDA" }, "departamento"},
		{"provincia inexistente", func(p *Persona) { p.Provincia = "NARNIA" }, "provincia"},
		{"provincia de otro departamento", func(p *Persona) { p.Provincia = "DATEM DEL MARANON" }, "provincia"},
		{"distrito inexistente", func(p *Persona) { p.Distrito = "CAHUAPANAS" }, "distrito"},
		{"edad negativa", func(p *Persona) { p.Edad = -1 }, "edad"},
		{"edad mayor a 110", func(p *Persona) { p.Edad = 110.5 }, "edad"},
		{"fecha mal formada", func(p *Persona) { p.FechaPrimeraDosis = "28/01/2022" }, "fecha_primera_dosis"},
		{"fecha imposible", func(p *Persona) { p.FechaPrimeraDosis = "2022-02-30" }, "fecha_primera_dosis"},
		{"fecha antes de la campaña", func(p *Persona) { p.FechaPrimeraDosis = "2021-02-08" }, "fecha_primera_dosis"},
		{"fecha después del corte", func(p *Persona) { p.FechaPrimeraDosis = "2025-12-01" }, "fecha_primera_dosis"},
		{"sexo inválido", func(p *Persona) { p.Sexo = "X" }, "sexo"},
		{"fabricante inválido", func(p *Persona) { p.Fabricante = "SPUTNIK" }, "fabricante"},
		{"falta el distrito", func(p *Persona) { p.Distrito = "  " }, "distrito"},
	}
	for _, caso := range casos {
		persona := personaP1
		caso.cambiar(&persona)
		_, err := CodificarPersona(persona)
		var validacion *ErrorValidacion
		if !errors.As(err, &validacion) {
			t.Errorf("%s: se esperaba ErrorValidacion, llegó %v", caso.nombre, err)
			continue
		}
		if validacion.Campo != caso.campo || validacion.Mensaje == "" {
			t.Errorf("%s: campo %q (%q), se esperaba %q", caso.nombre, validacion.Campo, validacion.Mensaje, caso.campo)
		}
	}
}

func TestCatalogo(t *testing.T) {
	catalogo, err := ObtenerCatalogo()
	if err != nil {
		t.Fatal(err)
	}
	provincias, distritos := 0, 0
	for _, departamento := range catalogo.Departamentos {
		provincias += len(departamento.Provincias)
		for _, provincia := range departamento.Provincias {
			distritos += len(provincia.Distritos)
			if provincia.Etiqueta == "" || provincia.PctRural < 0 || provincia.PctRural > 1 {
				t.Errorf("provincia incompleta: %+v", provincia.Nombre)
			}
		}
	}
	if len(catalogo.Departamentos) != 25 || provincias != 196 || distritos != 1885 {
		t.Errorf("catálogo con %d departamentos, %d provincias y %d distritos; se esperaban 25, 196 y 1885",
			len(catalogo.Departamentos), provincias, distritos)
	}
	fabricantes := []string{"PFIZER", "SINOPHARM", "ASTRAZENECA", "MODERNA", "DESCONOCIDO", "OTRO"}
	if len(catalogo.Fabricantes) != len(fabricantes) {
		t.Fatalf("fabricantes %v", catalogo.Fabricantes)
	}
	for indice, fabricante := range fabricantes {
		if catalogo.Fabricantes[indice] != fabricante {
			t.Errorf("fabricantes %v, se esperaba %v", catalogo.Fabricantes, fabricantes)
			break
		}
	}
	if catalogo.FechaInicioCampana != "2021-02-09" || catalogo.FechaCorte != "2025-11-30" || len(catalogo.Sexos) != 2 {
		t.Errorf("fechas o sexos inesperados: %s %s %v", catalogo.FechaInicioCampana, catalogo.FechaCorte, catalogo.Sexos)
	}
}

// Todos los distritos del catálogo se codifican y el ranking va de 1 a N.
func TestTodosLosDistritosSeCodificanYRanking(t *testing.T) {
	catalogo, _ := ObtenerCatalogo()
	primeros, maximo := 0, 0
	for _, departamento := range catalogo.Departamentos {
		for _, provincia := range departamento.Provincias {
			for _, distrito := range provincia.Distritos {
				persona := personaP1
				persona.Departamento, persona.Provincia, persona.Distrito = departamento.Etiqueta, provincia.Etiqueta, distrito.Etiqueta
				codificada, err := CodificarPersona(persona)
				if err != nil {
					t.Fatalf("%s/%s/%s (por etiqueta): %v", departamento.Nombre, provincia.Nombre, distrito.Nombre, err)
				}
				ranking := codificada.Contexto.Distrito.RankingNacional
				if ranking == 1 {
					primeros++
				}
				if ranking > maximo {
					maximo = ranking
				}
			}
		}
	}
	if primeros < 1 || maximo > 1885 {
		t.Errorf("ranking fuera de rango: %d en el puesto 1, máximo %d", primeros, maximo)
	}
}

func TestEtiquetasDeVariables(t *testing.T) {
	columnas, _ := ColumnasModelo()
	for _, columna := range columnas {
		if EtiquetaVariable(columna) == columna {
			t.Errorf("la variable %q no tiene etiqueta legible", columna)
		}
	}
	if got := EtiquetaVariable("te_distrito"); got != "Tasa histórica del distrito" {
		t.Errorf("te_distrito → %q", got)
	}
	if got := EtiquetaVariable("dep_ANCASH"); got != "Departamento de Áncash" {
		t.Errorf("dep_ANCASH → %q", got)
	}
}

// Muchas goroutines codifican a la vez (go test -race).
func TestCodificacionConcurrente(t *testing.T) {
	referencia := codificarSinError(t, personaP1)
	var grupo sync.WaitGroup
	errores := make(chan string, 64)
	for range 16 {
		grupo.Add(1)
		go func() {
			defer grupo.Done()
			for range 50 {
				codificada, err := CodificarPersona(personaP1)
				if err != nil {
					errores <- err.Error()
					return
				}
				for indice, valor := range codificada.Vector {
					if valor != referencia.Vector[indice] {
						errores <- "vector distinto entre goroutines"
						return
					}
				}
				if _, err := ObtenerCatalogo(); err != nil {
					errores <- err.Error()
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
