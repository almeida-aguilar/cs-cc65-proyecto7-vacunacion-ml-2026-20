// Package impacto sirve los agregados de impacto social versionados en
// internal/impacto/datos (ver docs/datos_impacto.md): el resumen nacional y la
// deserción por departamento, provincia y distrito. Los JSON se embeben en el
// binario y se leen una sola vez; después solo hay lecturas, así que las
// consultas son seguras para uso concurrente sin mutex.
package impacto

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"fmt"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"sync"
)

//go:embed datos/territorios.json
var territoriosImpactoJSON []byte

//go:embed datos/resumen.json
var resumenImpactoJSON []byte

// Niveles territoriales admitidos en GET /impacto/territorios.
const (
	NivelDepartamento = "departamento"
	NivelProvincia    = "provincia"
	NivelDistrito     = "distrito"
)

// Criterios de orden admitidos.
const (
	OrdenTasa         = "tasa"
	OrdenPorRecuperar = "por_recuperar"
)

// Límites de la consulta de territorios (docs/contrato_api_tb2.md, sección 4).
const (
	LimiteTerritoriosPorDefecto = 25
	LimiteTerritoriosMaximo     = 2000
)

// Umbrales de prioridad según las personas por recuperar (desertores).
const (
	UmbralPrioridadAlta  = 7000
	UmbralPrioridadMedia = 1500
)

// ErrorParametro indica un parámetro de consulta inválido; la API lo responde
// con 400.
type ErrorParametro struct {
	Parametro string
	Mensaje   string
}

// Error implementa error.
func (e *ErrorParametro) Error() string {
	return fmt.Sprintf("parámetro %q inválido: %s", e.Parametro, e.Mensaje)
}

// ParametrosTerritorios son los filtros de la consulta de territorios ya validados.
type ParametrosTerritorios struct {
	Nivel        string
	Departamento string // nombre normalizado (mayúsculas); vacío = todos
	Zona         string // "rural", "urbana" o vacío
	Orden        string
	Limite       int
	MinPersonas  int64
}

// TerritorioImpacto es una fila de la respuesta. Provincia y distrito son null en
// los niveles superiores.
type TerritorioImpacto struct {
	Departamento string  `json:"departamento"`
	Provincia    *string `json:"provincia"`
	Distrito     *string `json:"distrito"`
	Etiqueta     string  `json:"etiqueta"`
	Personas     int64   `json:"personas"`
	Desertores   int64   `json:"desertores"`
	Tasa         float64 `json:"tasa"`
	ZonaRural    bool    `json:"zona_rural"`
	PctRural     float64 `json:"pct_rural"`
	SinCenso     bool    `json:"sin_censo,omitempty"`
	PorRecuperar int64   `json:"por_recuperar"`
	Prioridad    string  `json:"prioridad"`
}

// RespuestaTerritorios es el cuerpo de GET /impacto/territorios. Total cuenta
// los territorios que pasan los filtros antes de aplicar el límite.
type RespuestaTerritorios struct {
	Nivel            string              `json:"nivel"`
	PromedioNacional float64             `json:"promedio_nacional"`
	Total            int                 `json:"total"`
	Items            []TerritorioImpacto `json:"items"`
}

// nodoTerritorioImpacto es la forma común de departamentos, provincias y distritos
// en territorios.json.
type nodoTerritorioImpacto struct {
	Nombre     string                  `json:"nombre"`
	Etiqueta   string                  `json:"etiqueta"`
	Personas   int64                   `json:"personas"`
	Desertores int64                   `json:"desertores"`
	Tasa       float64                 `json:"tasa"`
	ZonaRural  bool                    `json:"zona_rural"`
	PctRural   float64                 `json:"pct_rural"`
	SinCenso   bool                    `json:"sin_censo"`
	Provincias []nodoTerritorioImpacto `json:"provincias"`
	Distritos  []nodoTerritorioImpacto `json:"distritos"`
}

type archivoTerritoriosImpacto struct {
	PromedioNacional float64                 `json:"promedio_nacional"`
	Departamentos    []nodoTerritorioImpacto `json:"departamentos"`
}

// tablasImpacto guarda los territorios aplanados por nivel. Se construye una
// vez y luego solo se lee.
type tablasImpacto struct {
	promedioNacional float64
	porNivel         map[string][]TerritorioImpacto
	departamentos    map[string]struct{}
	resumen          json.RawMessage
}

var (
	cargaConsultas      sync.Once
	tablasConsultas     *tablasImpacto
	errorCargaConsultas error
)

// cargarConsultas decodifica los JSON embebidos la primera vez que se usan.
func cargarConsultas() (*tablasImpacto, error) {
	cargaConsultas.Do(func() {
		tablasConsultas, errorCargaConsultas = construirTablasImpacto(territoriosImpactoJSON, resumenImpactoJSON)
	})
	return tablasConsultas, errorCargaConsultas
}

// construirTablasImpacto aplana el árbol de territorios en una lista por nivel.
func construirTablasImpacto(territorios, resumen []byte) (*tablasImpacto, error) {
	var archivo archivoTerritoriosImpacto
	if err := json.Unmarshal(territorios, &archivo); err != nil {
		return nil, fmt.Errorf("no se pudo leer territorios.json: %w", err)
	}
	var compacto bytes.Buffer
	if err := json.Compact(&compacto, resumen); err != nil {
		return nil, fmt.Errorf("no se pudo leer resumen.json: %w", err)
	}
	resultado := &tablasImpacto{
		promedioNacional: archivo.PromedioNacional,
		porNivel:         map[string][]TerritorioImpacto{},
		departamentos:    map[string]struct{}{},
		resumen:          json.RawMessage(compacto.Bytes()),
	}
	for _, departamento := range archivo.Departamentos {
		resultado.departamentos[departamento.Nombre] = struct{}{}
		resultado.porNivel[NivelDepartamento] = append(resultado.porNivel[NivelDepartamento],
			nuevoTerritorioImpacto(departamento, departamento.Nombre, nil, nil))
		for _, provincia := range departamento.Provincias {
			nombreProvincia := provincia.Nombre
			resultado.porNivel[NivelProvincia] = append(resultado.porNivel[NivelProvincia],
				nuevoTerritorioImpacto(provincia, departamento.Nombre, &nombreProvincia, nil))
			for _, distrito := range provincia.Distritos {
				nombreDistrito := distrito.Nombre
				fila := nuevoTerritorioImpacto(distrito, departamento.Nombre, &nombreProvincia, &nombreDistrito)
				// Los distritos heredan la marca sin censo de su provincia.
				fila.SinCenso = provincia.SinCenso
				resultado.porNivel[NivelDistrito] = append(resultado.porNivel[NivelDistrito], fila)
			}
		}
	}
	return resultado, nil
}

func nuevoTerritorioImpacto(nodo nodoTerritorioImpacto, departamento string, provincia, distrito *string) TerritorioImpacto {
	return TerritorioImpacto{
		Departamento: departamento,
		Provincia:    provincia,
		Distrito:     distrito,
		Etiqueta:     nodo.Etiqueta,
		Personas:     nodo.Personas,
		Desertores:   nodo.Desertores,
		Tasa:         nodo.Tasa,
		ZonaRural:    nodo.ZonaRural,
		PctRural:     nodo.PctRural,
		SinCenso:     nodo.SinCenso,
		PorRecuperar: nodo.Desertores,
		Prioridad:    Prioridad(nodo.Desertores),
	}
}

// Prioridad clasifica un territorio por las personas que faltan recuperar:
// alta desde 7000, media desde 1500 y baja en el resto.
func Prioridad(porRecuperar int64) string {
	switch {
	case porRecuperar >= UmbralPrioridadAlta:
		return "alta"
	case porRecuperar >= UmbralPrioridadMedia:
		return "media"
	}
	return "baja"
}

// ResumenImpacto devuelve el cuerpo de GET /impacto/resumen (resumen.json compactado).
func ResumenImpacto() (json.RawMessage, error) {
	datos, err := cargarConsultas()
	if err != nil {
		return nil, err
	}
	return datos.resumen, nil
}

// ParametrosDesdeConsulta valida el query string de GET /impacto/territorios
// y completa los valores por defecto. Devuelve *ErrorParametro si algo no es
// válido.
func ParametrosDesdeConsulta(consulta url.Values) (ParametrosTerritorios, error) {
	parametros := ParametrosTerritorios{Orden: OrdenTasa, Limite: LimiteTerritoriosPorDefecto}

	parametros.Nivel = strings.ToLower(strings.TrimSpace(consulta.Get("nivel")))
	switch parametros.Nivel {
	case NivelDepartamento, NivelProvincia, NivelDistrito:
	case "":
		return parametros, &ErrorParametro{"nivel", "es obligatorio (departamento, provincia o distrito)"}
	default:
		return parametros, &ErrorParametro{"nivel", fmt.Sprintf("%q no es departamento, provincia ni distrito", parametros.Nivel)}
	}

	parametros.Departamento = strings.ToUpper(strings.TrimSpace(consulta.Get("departamento")))

	parametros.Zona = strings.ToLower(strings.TrimSpace(consulta.Get("zona")))
	if parametros.Zona != "" && parametros.Zona != "rural" && parametros.Zona != "urbana" {
		return parametros, &ErrorParametro{"zona", fmt.Sprintf("%q no es rural ni urbana", parametros.Zona)}
	}

	if orden := strings.ToLower(strings.TrimSpace(consulta.Get("orden"))); orden != "" {
		if orden != OrdenTasa && orden != OrdenPorRecuperar {
			return parametros, &ErrorParametro{"orden", fmt.Sprintf("%q no es tasa ni por_recuperar", orden)}
		}
		parametros.Orden = orden
	}

	if texto := strings.TrimSpace(consulta.Get("limite")); texto != "" {
		limite, err := strconv.Atoi(texto)
		if err != nil || limite < 1 || limite > LimiteTerritoriosMaximo {
			return parametros, &ErrorParametro{"limite", fmt.Sprintf("debe ser un entero entre 1 y %d", LimiteTerritoriosMaximo)}
		}
		parametros.Limite = limite
	}

	if texto := strings.TrimSpace(consulta.Get("min_personas")); texto != "" {
		minimo, err := strconv.ParseInt(texto, 10, 64)
		if err != nil || minimo < 0 {
			return parametros, &ErrorParametro{"min_personas", "debe ser un entero mayor o igual a 0"}
		}
		parametros.MinPersonas = minimo
	}
	return parametros, nil
}

// ConsultarTerritorios filtra, ordena y recorta los territorios del nivel
// pedido. Devuelve *ErrorParametro si el departamento no existe.
func ConsultarTerritorios(parametros ParametrosTerritorios) (*RespuestaTerritorios, error) {
	datos, err := cargarConsultas()
	if err != nil {
		return nil, err
	}
	filas, existe := datos.porNivel[parametros.Nivel]
	if !existe {
		return nil, &ErrorParametro{"nivel", fmt.Sprintf("%q no es departamento, provincia ni distrito", parametros.Nivel)}
	}
	if parametros.Departamento != "" {
		if _, ok := datos.departamentos[parametros.Departamento]; !ok {
			return nil, &ErrorParametro{"departamento", fmt.Sprintf("%q no existe", parametros.Departamento)}
		}
	}

	seleccion := make([]TerritorioImpacto, 0, len(filas))
	for _, fila := range filas {
		if parametros.Departamento != "" && fila.Departamento != parametros.Departamento {
			continue
		}
		if parametros.Zona == "rural" && !fila.ZonaRural || parametros.Zona == "urbana" && fila.ZonaRural {
			continue
		}
		if fila.Personas < parametros.MinPersonas {
			continue
		}
		seleccion = append(seleccion, fila)
	}

	sort.SliceStable(seleccion, func(i, j int) bool {
		a, b := seleccion[i], seleccion[j]
		if parametros.Orden == OrdenPorRecuperar && a.PorRecuperar != b.PorRecuperar {
			return a.PorRecuperar > b.PorRecuperar
		}
		if a.Tasa != b.Tasa {
			return a.Tasa > b.Tasa
		}
		return a.Personas > b.Personas
	})

	limite := parametros.Limite
	if limite <= 0 {
		limite = LimiteTerritoriosPorDefecto
	}
	if limite > LimiteTerritoriosMaximo {
		limite = LimiteTerritoriosMaximo
	}
	total := len(seleccion)
	if len(seleccion) > limite {
		seleccion = seleccion[:limite]
	}
	return &RespuestaTerritorios{
		Nivel:            parametros.Nivel,
		PromedioNacional: datos.promedioNacional,
		Total:            total,
		Items:            seleccion,
	}, nil
}
