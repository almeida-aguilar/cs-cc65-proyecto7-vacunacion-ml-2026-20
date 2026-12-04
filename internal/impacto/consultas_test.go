package impacto

import (
	"encoding/json"
	"errors"
	"net/url"
	"sync"
	"testing"
)

// consultar valida el query y ejecuta la consulta; falla la prueba si hay error.
func consultar(t *testing.T, query string) *RespuestaTerritorios {
	t.Helper()
	valores, err := url.ParseQuery(query)
	if err != nil {
		t.Fatalf("query inválido %q: %v", query, err)
	}
	parametros, err := ParametrosDesdeConsulta(valores)
	if err != nil {
		t.Fatalf("ParametrosDesdeConsulta(%q): %v", query, err)
	}
	respuesta, err := ConsultarTerritorios(parametros)
	if err != nil {
		t.Fatalf("ConsultarTerritorios(%q): %v", query, err)
	}
	return respuesta
}

func TestLosDatosEmbebidosCuadran(t *testing.T) {
	respuesta := consultar(t, "nivel=departamento&limite=2000")
	if respuesta.Total != 25 || len(respuesta.Items) != 25 {
		t.Fatalf("departamentos = %d (%d items), se esperaban 25", respuesta.Total, len(respuesta.Items))
	}
	if respuesta.PromedioNacional != 0.0659 {
		t.Errorf("promedio_nacional = %v, se esperaba 0.0659", respuesta.PromedioNacional)
	}
	var personas, desertores int64
	for _, fila := range respuesta.Items {
		personas += fila.Personas
		desertores += fila.Desertores
		if fila.Provincia != nil || fila.Distrito != nil {
			t.Errorf("en nivel departamento provincia y distrito deben ser null: %+v", fila)
		}
	}
	if personas != 30654524 || desertores != 2020252 {
		t.Errorf("totales %d personas / %d desertores, se esperaban 30654524 / 2020252", personas, desertores)
	}
	if total := consultar(t, "nivel=provincia&limite=2000").Total; total != 196 {
		t.Errorf("provincias = %d, se esperaban 196", total)
	}
	if total := consultar(t, "nivel=distrito&limite=2000").Total; total != 1885 {
		t.Errorf("distritos = %d, se esperaban 1885", total)
	}
}

func TestFiltrosDeTerritorios(t *testing.T) {
	loreto := consultar(t, "nivel=provincia&departamento=loreto&limite=100")
	if loreto.Total != 8 {
		t.Errorf("provincias de Loreto = %d, se esperaban 8", loreto.Total)
	}
	for _, fila := range loreto.Items {
		if fila.Departamento != "LORETO" || fila.Provincia == nil || fila.Distrito != nil {
			t.Errorf("fila fuera del filtro o con forma inesperada: %+v", fila)
		}
	}
	if total := consultar(t, "nivel=distrito&departamento=LORETO&limite=2000").Total; total != 53 {
		t.Errorf("distritos de Loreto = %d, se esperaban 53", total)
	}

	rurales := consultar(t, "nivel=provincia&zona=rural&limite=2000")
	urbanas := consultar(t, "nivel=provincia&zona=urbana&limite=2000")
	if rurales.Total != 110 || rurales.Total+urbanas.Total != 196 {
		t.Errorf("rurales %d + urbanas %d, se esperaban 110 + 86", rurales.Total, urbanas.Total)
	}
	for _, fila := range rurales.Items {
		if !fila.ZonaRural {
			t.Errorf("provincia urbana en el filtro rural: %+v", fila)
		}
	}

	grandes := consultar(t, "nivel=distrito&min_personas=500&limite=2000")
	if grandes.Total != 1702 {
		t.Errorf("distritos con 500 personas o más = %d, se esperaban 1702", grandes.Total)
	}
	for _, fila := range grandes.Items {
		if fila.Personas < 500 {
			t.Errorf("distrito con menos de 500 personas: %+v", fila)
		}
	}

	sinCenso := 0
	for _, fila := range consultar(t, "nivel=provincia&departamento=MADRE DE DIOS").Items {
		if fila.SinCenso {
			sinCenso++
		}
	}
	if sinCenso != 3 {
		t.Errorf("provincias sin censo en Madre de Dios = %d, se esperaban 3", sinCenso)
	}
}

func TestOrdenYLimite(t *testing.T) {
	porTasa := consultar(t, "nivel=departamento&limite=5")
	if len(porTasa.Items) != 5 || porTasa.Total != 25 {
		t.Fatalf("limite=5 devolvió %d items (total %d)", len(porTasa.Items), porTasa.Total)
	}
	if porTasa.Items[0].Departamento != "MADRE DE DIOS" {
		t.Errorf("mayor tasa = %s, se esperaba MADRE DE DIOS", porTasa.Items[0].Departamento)
	}
	for indice := 1; indice < len(porTasa.Items); indice++ {
		if porTasa.Items[indice].Tasa > porTasa.Items[indice-1].Tasa {
			t.Errorf("orden por tasa roto en la posición %d", indice)
		}
	}

	porRecuperar := consultar(t, "nivel=provincia&zona=rural&orden=por_recuperar&limite=10")
	if *porRecuperar.Items[0].Provincia != "SATIPO" || porRecuperar.Items[0].PorRecuperar != 18360 {
		t.Errorf("primera provincia rural por recuperar = %+v, se esperaba SATIPO con 18360", porRecuperar.Items[0])
	}
	for indice, fila := range porRecuperar.Items {
		if fila.PorRecuperar != fila.Desertores {
			t.Errorf("por_recuperar debe ser igual a desertores: %+v", fila)
		}
		if indice > 0 && fila.PorRecuperar > porRecuperar.Items[indice-1].PorRecuperar {
			t.Errorf("orden por por_recuperar roto en la posición %d", indice)
		}
	}

	if n := len(consultar(t, "nivel=distrito").Items); n != LimiteTerritoriosPorDefecto {
		t.Errorf("sin limite se devolvieron %d, se esperaban %d", n, LimiteTerritoriosPorDefecto)
	}
	if n := len(consultar(t, "nivel=distrito&limite=2000").Items); n != 1885 {
		t.Errorf("limite=2000 devolvió %d distritos, se esperaban 1885", n)
	}
	// Llamada directa con un límite mayor al máximo: se recorta al máximo.
	directa, err := ConsultarTerritorios(ParametrosTerritorios{Nivel: NivelDistrito, Orden: OrdenTasa, Limite: 5000})
	if err != nil || len(directa.Items) > LimiteTerritoriosMaximo {
		t.Errorf("límite directo 5000: err %v, %d items", err, len(directa.Items))
	}
}

func TestPrioridad(t *testing.T) {
	casos := map[int64]string{0: "baja", 1499: "baja", 1500: "media", 6999: "media", 7000: "alta", 18360: "alta"}
	for porRecuperar, esperada := range casos {
		if obtenida := Prioridad(porRecuperar); obtenida != esperada {
			t.Errorf("Prioridad(%d) = %q, se esperaba %q", porRecuperar, obtenida, esperada)
		}
	}
	for _, fila := range consultar(t, "nivel=provincia&limite=2000").Items {
		if fila.Prioridad != Prioridad(fila.PorRecuperar) {
			t.Errorf("prioridad inconsistente: %+v", fila)
		}
	}
}

func TestParametrosInvalidos(t *testing.T) {
	casos := map[string]string{
		"":                                  "nivel",
		"nivel=pais":                        "nivel",
		"nivel=provincia&zona=costa":        "zona",
		"nivel=provincia&orden=personas":    "orden",
		"nivel=provincia&limite=0":          "limite",
		"nivel=provincia&limite=2001":       "limite",
		"nivel=provincia&limite=diez":       "limite",
		"nivel=provincia&min_personas=-1":   "min_personas",
		"nivel=provincia&min_personas=1.5":  "min_personas",
		"nivel=provincia&departamento=XXXX": "departamento",
	}
	for query, parametroEsperado := range casos {
		valores, _ := url.ParseQuery(query)
		parametros, err := ParametrosDesdeConsulta(valores)
		if err == nil {
			_, err = ConsultarTerritorios(parametros)
		}
		var errorParametro *ErrorParametro
		if !errors.As(err, &errorParametro) {
			t.Errorf("%q: se esperaba *ErrorParametro, llegó %v", query, err)
			continue
		}
		if errorParametro.Parametro != parametroEsperado {
			t.Errorf("%q: parámetro %q, se esperaba %q", query, errorParametro.Parametro, parametroEsperado)
		}
	}
}

func TestResumenImpacto(t *testing.T) {
	crudo, err := ResumenImpacto()
	if err != nil {
		t.Fatalf("ResumenImpacto: %v", err)
	}
	var resumen struct {
		Personas         int64     `json:"personas"`
		Tasa             float64   `json:"tasa"`
		RiesgoRelativo   float64   `json:"riesgo_relativo"`
		IC95             []float64 `json:"ic95_pp"`
		ModeloReferencia struct {
			AUC float64 `json:"auc"`
		} `json:"modelo_referencia"`
		PorEdadZona []json.RawMessage `json:"por_edad_zona"`
	}
	if err := json.Unmarshal(crudo, &resumen); err != nil {
		t.Fatalf("resumen inválido: %v", err)
	}
	if resumen.Personas != 30654524 || resumen.Tasa != 0.0659 || resumen.RiesgoRelativo != 1.4 ||
		len(resumen.IC95) != 2 || resumen.ModeloReferencia.AUC != 0.878 || len(resumen.PorEdadZona) == 0 {
		t.Errorf("resumen inesperado: %+v", resumen)
	}
}

// Muchas consultas a la vez sobre las mismas tablas (incluida la primera
// carga): con -race no debe haber carreras y todas deben coincidir.
func TestConsultasConcurrentes(t *testing.T) {
	var grupo sync.WaitGroup
	errores := make(chan error, 64)
	for indice := 0; indice < 64; indice++ {
		grupo.Add(1)
		go func(indice int) {
			defer grupo.Done()
			nivel := []string{NivelDepartamento, NivelProvincia, NivelDistrito}[indice%3]
			respuesta, err := ConsultarTerritorios(ParametrosTerritorios{Nivel: nivel, Orden: OrdenPorRecuperar, Limite: 10})
			if err != nil {
				errores <- err
				return
			}
			if len(respuesta.Items) != 10 {
				errores <- errors.New("se esperaban 10 items")
				return
			}
			// Modificar la copia recibida no debe afectar a otras consultas.
			respuesta.Items[0].Etiqueta = "modificada"
		}(indice)
	}
	grupo.Wait()
	close(errores)
	for err := range errores {
		t.Error(err)
	}
	if consultar(t, "nivel=departamento&limite=1").Items[0].Etiqueta == "modificada" {
		t.Error("una consulta modificó los datos compartidos")
	}
}
