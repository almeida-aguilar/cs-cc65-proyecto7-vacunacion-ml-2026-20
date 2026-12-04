// Package impacto reúne los agregados versionados en internal/impacto/datos
// (ver docs/datos_impacto.md). Este archivo arma el vector de 50 variables del
// modelo a partir de datos legibles de una persona (POST /predict/persona),
// sirve el catálogo de territorios de GET /catalogos y el contexto territorial
// de la respuesta. Las tablas se cargan una sola vez y después solo se leen,
// así que todas las funciones son seguras para uso concurrente.
package impacto

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"sort"
	"strings"
	"sync"
	"time"
)

//go:embed datos/codificacion.json
var codificacionJSON []byte

//go:embed datos/territorios.json
var territoriosCatalogoJSON []byte

// formatoFecha es el formato de fecha_primera_dosis (AAAA-MM-DD).
const formatoFecha = "2006-01-02"

// Persona son los datos legibles que envía la SPA. Los nombres de territorio,
// el sexo y el fabricante se aceptan con mayúsculas/minúsculas y tildes
// indistintas: se normalizan antes de buscarlos (ver NormalizarTerritorio).
type Persona struct {
	Edad              float64 `json:"edad"`
	Sexo              string  `json:"sexo"`
	Departamento      string  `json:"departamento"`
	Provincia         string  `json:"provincia"`
	Distrito          string  `json:"distrito"`
	Fabricante        string  `json:"fabricante"`
	FechaPrimeraDosis string  `json:"fecha_primera_dosis"`
}

// PersonaNormalizada es la persona tal como la entendió la API (valores
// normalizados), más la zona rural de su provincia y su grupo etario.
type PersonaNormalizada struct {
	Edad              float64 `json:"edad"`
	Sexo              string  `json:"sexo"`
	Departamento      string  `json:"departamento"`
	Provincia         string  `json:"provincia"`
	Distrito          string  `json:"distrito"`
	ZonaRural         bool    `json:"zona_rural"`
	Fabricante        string  `json:"fabricante"`
	FechaPrimeraDosis string  `json:"fecha_primera_dosis"`
	GrupoEtario       string  `json:"grupo_etario"`
}

// ContextoTerritorio es la deserción observada en un territorio. El ranking
// solo se informa para el distrito (1 = mayor tasa del país).
type ContextoTerritorio struct {
	Tasa            float64 `json:"tasa"`
	Personas        int64   `json:"personas"`
	RankingNacional int     `json:"ranking_nacional,omitempty"`
}

// ContextoPersona es el bloque "contexto" de POST /predict/persona.
type ContextoPersona struct {
	Distrito     ContextoTerritorio `json:"distrito"`
	Provincia    ContextoTerritorio `json:"provincia"`
	Departamento ContextoTerritorio `json:"departamento"`
	Nacional     ContextoTerritorio `json:"nacional"`
}

// PersonaCodificada es el resultado de CodificarPersona: el vector sin
// estandarizar en el orden de ColumnasModelo, la persona normalizada y su
// contexto territorial.
type PersonaCodificada struct {
	Vector   []float64
	Persona  PersonaNormalizada
	Contexto ContextoPersona
}

// ErrorValidacion indica un dato de la persona que no se puede codificar.
// La API lo traduce a 400 con el mensaje tal cual.
type ErrorValidacion struct {
	Campo   string
	Mensaje string
}

// Error devuelve el mensaje en español, listo para mostrar al usuario.
func (e *ErrorValidacion) Error() string { return e.Mensaje }

func errorCampo(campo, formato string, valores ...any) *ErrorValidacion {
	return &ErrorValidacion{Campo: campo, Mensaje: fmt.Sprintf(formato, valores...)}
}

// Catalogo es el cuerpo de GET /catalogos.
type Catalogo struct {
	Departamentos      []CatalogoDepartamento `json:"departamentos"`
	Fabricantes        []string               `json:"fabricantes"`
	Sexos              []string               `json:"sexos"`
	FechaInicioCampana string                 `json:"fecha_inicio_campana"`
	FechaCorte         string                 `json:"fecha_corte"`
}

// CatalogoDepartamento es un departamento con sus provincias.
type CatalogoDepartamento struct {
	Nombre     string              `json:"nombre"`
	Etiqueta   string              `json:"etiqueta"`
	Provincias []CatalogoProvincia `json:"provincias"`
}

// CatalogoProvincia es una provincia con su ruralidad (Censo 2017) y sus distritos.
type CatalogoProvincia struct {
	Nombre    string             `json:"nombre"`
	Etiqueta  string             `json:"etiqueta"`
	ZonaRural bool               `json:"zona_rural"`
	PctRural  float64            `json:"pct_rural"`
	Distritos []CatalogoDistrito `json:"distritos"`
}

// CatalogoDistrito es un distrito del selector en cascada.
type CatalogoDistrito struct {
	Nombre   string `json:"nombre"`
	Etiqueta string `json:"etiqueta"`
}

// ------------------------------------------------------------ formato JSON

// codArchivo refleja codificacion.json (solo los campos que se usan).
type codArchivo struct {
	Columnas    []string `json:"columnas"`
	NVariables  int      `json:"n_variables"`
	FechaInicio string   `json:"fecha_inicio_campana"`
	FechaCorte  string   `json:"fecha_corte"`
	Sexo        struct {
		Columna string   `json:"columna"`
		Valor1  string   `json:"valor_1"`
		Valores []string `json:"valores"`
	} `json:"sexo"`
	Edad struct {
		Columna string  `json:"columna"`
		Minimo  float64 `json:"minimo"`
		Maximo  float64 `json:"maximo"`
		Grupos  []struct {
			Grupo         string  `json:"grupo"`
			Desde         float64 `json:"desde"`
			HastaExcluido float64 `json:"hasta_excluido"`
			Columna       string  `json:"columna"`
		} `json:"grupos"`
	} `json:"edad"`
	Fabricantes struct {
		Columnas map[string]string `json:"columnas"`
		Otro     string            `json:"otro"`
	} `json:"fabricantes"`
	Departamentos map[string]struct {
		Columna          string  `json:"columna"`
		PctRuralDefecto  float64 `json:"pct_rural_defecto"`
		ZonaRuralDefecto int     `json:"zona_rural_defecto"`
	} `json:"departamentos"`
	Provincias map[string]struct {
		TeProvincia       float64 `json:"te_provincia"`
		PctRuralProvincia float64 `json:"pct_rural_provincia"`
		ZonaRural         int     `json:"zona_rural"`
	} `json:"provincias"`
	Distritos map[string]struct {
		TeDistrito float64 `json:"te_distrito"`
	} `json:"distritos"`
	Defecto struct {
		TeProvincia float64 `json:"te_provincia"`
		TeDistrito  float64 `json:"te_distrito"`
	} `json:"defecto"`
}

// codTerritorioArchivo es un nodo de territorios.json (departamento,
// provincia o distrito; los hijos solo existen en los dos primeros niveles).
type codTerritorioArchivo struct {
	Nombre     string                 `json:"nombre"`
	Etiqueta   string                 `json:"etiqueta"`
	Personas   int64                  `json:"personas"`
	Tasa       float64                `json:"tasa"`
	ZonaRural  bool                   `json:"zona_rural"`
	PctRural   float64                `json:"pct_rural"`
	Provincias []codTerritorioArchivo `json:"provincias"`
	Distritos  []codTerritorioArchivo `json:"distritos"`
}

type codTerritoriosArchivo struct {
	PromedioNacional float64                `json:"promedio_nacional"`
	Personas         int64                  `json:"personas"`
	Departamentos    []codTerritorioArchivo `json:"departamentos"`
}

// ------------------------------------------------------------ tablas en memoria

type codGrupoEdad struct {
	grupo         string
	desde, hasta  float64
	indiceColumna int
}

// codTablas es el estado de solo lectura que se arma una vez al cargar.
type codTablas struct {
	columnas       []string
	indice         map[string]int
	inicio, corte  time.Time
	edadMin        float64
	edadMax        float64
	grupos         []codGrupoEdad
	sexoValor1     string
	sexos          []string
	fabricantes    []string       // en el orden de las columnas fab_*
	fabColumna     map[string]int // fabricante → índice de su columna
	depColumna     map[string]int
	depPctDefecto  map[string]float64
	depZonaDefecto map[string]float64
	teProvincia    map[string]float64 // "DEP|PROV"
	pctProvincia   map[string]float64
	zonaProvincia  map[string]float64
	teDistrito     map[string]float64 // "DEP|PROV|DIST"
	teDefectoProv  float64
	teDefectoDist  float64

	catalogo          *Catalogo
	contextos         map[string]ContextoTerritorio // "DEP", "DEP|PROV", "DEP|PROV|DIST"
	nacional          ContextoTerritorio
	departamentosDe   map[string][]string // provincia → departamentos donde existe
	etiquetaVariables map[string]string
}

// cargarTablas lee y valida los JSON embebidos una sola vez.
var cargarTablas = sync.OnceValues(func() (*codTablas, error) {
	return construirTablas(codificacionJSON, territoriosCatalogoJSON)
})

// CargarCodificacion fuerza la carga de las tablas y devuelve el error de
// validación, si lo hay. Las demás funciones la llaman por su cuenta; sirve
// para fallar pronto al arrancar.
func CargarCodificacion() error {
	_, err := cargarTablas()
	return err
}

func construirTablas(contenidoCodificacion, contenidoTerritorios []byte) (*codTablas, error) {
	var archivo codArchivo
	if err := json.Unmarshal(contenidoCodificacion, &archivo); err != nil {
		return nil, fmt.Errorf("codificacion.json no es válido: %w", err)
	}
	var territorios codTerritoriosArchivo
	if err := json.Unmarshal(contenidoTerritorios, &territorios); err != nil {
		return nil, fmt.Errorf("territorios.json no es válido: %w", err)
	}
	if len(archivo.Columnas) == 0 || len(archivo.Columnas) != archivo.NVariables {
		return nil, fmt.Errorf("codificacion.json declara %d variables y lista %d columnas", archivo.NVariables, len(archivo.Columnas))
	}

	tablas := &codTablas{
		columnas:        archivo.Columnas,
		indice:          make(map[string]int, len(archivo.Columnas)),
		edadMin:         archivo.Edad.Minimo,
		edadMax:         archivo.Edad.Maximo,
		sexoValor1:      archivo.Sexo.Valor1,
		sexos:           archivo.Sexo.Valores,
		fabColumna:      map[string]int{},
		depColumna:      map[string]int{},
		depPctDefecto:   map[string]float64{},
		depZonaDefecto:  map[string]float64{},
		teProvincia:     map[string]float64{},
		pctProvincia:    map[string]float64{},
		zonaProvincia:   map[string]float64{},
		teDistrito:      map[string]float64{},
		teDefectoProv:   archivo.Defecto.TeProvincia,
		teDefectoDist:   archivo.Defecto.TeDistrito,
		contextos:       map[string]ContextoTerritorio{},
		departamentosDe: map[string][]string{},
	}
	for posicion, columna := range archivo.Columnas {
		if _, repetida := tablas.indice[columna]; repetida {
			return nil, fmt.Errorf("la columna %q está repetida en codificacion.json", columna)
		}
		tablas.indice[columna] = posicion
	}
	columnaExistente := func(columna string) (int, error) {
		posicion, ok := tablas.indice[columna]
		if !ok {
			return 0, fmt.Errorf("la columna %q no figura en la lista de columnas", columna)
		}
		return posicion, nil
	}
	for _, fija := range []string{"edad", "edad_imputada", "dias_desde_inicio", "mes_sin", "mes_cos",
		"te_provincia", "te_distrito", "pct_rural_provincia", "zona_rural", archivo.Sexo.Columna} {
		if _, err := columnaExistente(fija); err != nil {
			return nil, err
		}
	}

	var err error
	if tablas.inicio, err = time.Parse(formatoFecha, archivo.FechaInicio); err != nil {
		return nil, fmt.Errorf("fecha_inicio_campana inválida: %w", err)
	}
	if tablas.corte, err = time.Parse(formatoFecha, archivo.FechaCorte); err != nil {
		return nil, fmt.Errorf("fecha_corte inválida: %w", err)
	}

	// Grupos etarios: contiguos y cubriendo [mínimo, máximo].
	for posicion, grupo := range archivo.Edad.Grupos {
		indiceColumna, err := columnaExistente(grupo.Columna)
		if err != nil {
			return nil, err
		}
		if posicion > 0 && grupo.Desde != archivo.Edad.Grupos[posicion-1].HastaExcluido {
			return nil, fmt.Errorf("los grupos etarios no son contiguos en %q", grupo.Grupo)
		}
		tablas.grupos = append(tablas.grupos, codGrupoEdad{grupo: grupo.Grupo, desde: grupo.Desde, hasta: grupo.HastaExcluido, indiceColumna: indiceColumna})
	}
	if len(tablas.grupos) == 0 || tablas.grupos[0].desde > tablas.edadMin || tablas.grupos[len(tablas.grupos)-1].hasta <= tablas.edadMax {
		return nil, fmt.Errorf("los grupos etarios no cubren las edades de %g a %g", tablas.edadMin, tablas.edadMax)
	}

	// Fabricantes, en el orden de sus columnas (así lo lista el contrato).
	for fabricante, columna := range archivo.Fabricantes.Columnas {
		indiceColumna, err := columnaExistente(columna)
		if err != nil {
			return nil, err
		}
		tablas.fabColumna[fabricante] = indiceColumna
		tablas.fabricantes = append(tablas.fabricantes, fabricante)
	}
	if _, err := columnaExistente(archivo.Fabricantes.Otro); err != nil {
		return nil, err
	}
	sort.Slice(tablas.fabricantes, func(i, j int) bool {
		return tablas.fabColumna[tablas.fabricantes[i]] < tablas.fabColumna[tablas.fabricantes[j]]
	})

	for nombre, departamento := range archivo.Departamentos {
		indiceColumna, err := columnaExistente(departamento.Columna)
		if err != nil {
			return nil, err
		}
		tablas.depColumna[nombre] = indiceColumna
		tablas.depPctDefecto[nombre] = departamento.PctRuralDefecto
		tablas.depZonaDefecto[nombre] = float64(departamento.ZonaRuralDefecto)
	}
	for clave, provincia := range archivo.Provincias {
		tablas.teProvincia[clave] = provincia.TeProvincia
		tablas.pctProvincia[clave] = provincia.PctRuralProvincia
		tablas.zonaProvincia[clave] = float64(provincia.ZonaRural)
	}
	for clave, distrito := range archivo.Distritos {
		tablas.teDistrito[clave] = distrito.TeDistrito
	}

	if err := tablas.cargarTerritorios(&territorios); err != nil {
		return nil, err
	}
	tablas.armarEtiquetas()
	return tablas, nil
}

// cargarTerritorios arma el catálogo, los contextos y el ranking de distritos,
// y comprueba que cada territorio del catálogo se pueda codificar.
func (t *codTablas) cargarTerritorios(territorios *codTerritoriosArchivo) error {
	t.nacional = ContextoTerritorio{Tasa: territorios.PromedioNacional, Personas: territorios.Personas}
	t.catalogo = &Catalogo{
		Fabricantes:        t.fabricantes,
		Sexos:              t.sexos,
		FechaInicioCampana: t.inicio.Format(formatoFecha),
		FechaCorte:         t.corte.Format(formatoFecha),
	}
	var tasasDistritos []float64
	var clavesDistritos []string
	for _, departamento := range territorios.Departamentos {
		if _, ok := t.depColumna[departamento.Nombre]; !ok {
			return fmt.Errorf("el departamento %q de territorios.json no tiene columna en codificacion.json", departamento.Nombre)
		}
		t.contextos[departamento.Nombre] = ContextoTerritorio{Tasa: departamento.Tasa, Personas: departamento.Personas}
		catalogoDep := CatalogoDepartamento{Nombre: departamento.Nombre, Etiqueta: departamento.Etiqueta}
		for _, provincia := range departamento.Provincias {
			claveProv := departamento.Nombre + "|" + provincia.Nombre
			if _, ok := t.teProvincia[claveProv]; !ok {
				return fmt.Errorf("la provincia %q de territorios.json no está en codificacion.json", claveProv)
			}
			t.contextos[claveProv] = ContextoTerritorio{Tasa: provincia.Tasa, Personas: provincia.Personas}
			t.departamentosDe[provincia.Nombre] = append(t.departamentosDe[provincia.Nombre], departamento.Nombre)
			catalogoProv := CatalogoProvincia{
				Nombre: provincia.Nombre, Etiqueta: provincia.Etiqueta,
				ZonaRural: provincia.ZonaRural, PctRural: provincia.PctRural,
			}
			for _, distrito := range provincia.Distritos {
				claveDist := claveProv + "|" + distrito.Nombre
				if _, ok := t.teDistrito[claveDist]; !ok {
					return fmt.Errorf("el distrito %q de territorios.json no está en codificacion.json", claveDist)
				}
				t.contextos[claveDist] = ContextoTerritorio{Tasa: distrito.Tasa, Personas: distrito.Personas}
				tasasDistritos = append(tasasDistritos, distrito.Tasa)
				clavesDistritos = append(clavesDistritos, claveDist)
				catalogoProv.Distritos = append(catalogoProv.Distritos, CatalogoDistrito{Nombre: distrito.Nombre, Etiqueta: distrito.Etiqueta})
			}
			catalogoDep.Provincias = append(catalogoDep.Provincias, catalogoProv)
		}
		t.catalogo.Departamentos = append(t.catalogo.Departamentos, catalogoDep)
	}

	// Ranking por tasa descendente; los empates comparten puesto (1, 2, 2, 4…).
	ordenadas := append([]float64(nil), tasasDistritos...)
	sort.Sort(sort.Reverse(sort.Float64Slice(ordenadas)))
	for posicion, clave := range clavesDistritos {
		tasa := tasasDistritos[posicion]
		mayores := sort.Search(len(ordenadas), func(i int) bool { return ordenadas[i] <= tasa })
		contexto := t.contextos[clave]
		contexto.RankingNacional = mayores + 1
		t.contextos[clave] = contexto
	}
	return nil
}

// armarEtiquetas traduce cada variable del modelo a un texto legible.
func (t *codTablas) armarEtiquetas() {
	fijas := map[string]string{
		"edad":                "Edad",
		"dias_desde_inicio":   "Días desde el inicio de la campaña",
		"te_provincia":        "Tasa histórica de la provincia",
		"te_distrito":         "Tasa histórica del distrito",
		"edad_imputada":       "Edad imputada",
		"sexo_masculino":      "Sexo masculino",
		"zona_rural":          "Provincia rural",
		"pct_rural_provincia": "Porcentaje rural de la provincia",
		"mes_sin":             "Mes de la 1.ª dosis (componente seno)",
		"mes_cos":             "Mes de la 1.ª dosis (componente coseno)",
	}
	nombresFabricante := map[string]string{
		"PFIZER": "Pfizer", "SINOPHARM": "Sinopharm", "ASTRAZENECA": "AstraZeneca",
		"MODERNA": "Moderna", "DESCONOCIDO": "desconocido", "OTRO": "otro",
	}
	t.etiquetaVariables = make(map[string]string, len(t.columnas))
	for nombre, etiqueta := range fijas {
		t.etiquetaVariables[nombre] = etiqueta
	}
	for _, grupo := range t.grupos {
		t.etiquetaVariables[t.columnas[grupo.indiceColumna]] = "Grupo etario " + grupo.grupo + " años"
	}
	for fabricante, indiceColumna := range t.fabColumna {
		nombre, ok := nombresFabricante[fabricante]
		if !ok {
			nombre = fabricante
		}
		t.etiquetaVariables[t.columnas[indiceColumna]] = "Fabricante " + nombre
	}
	for _, departamento := range t.catalogo.Departamentos {
		t.etiquetaVariables[t.columnas[t.depColumna[departamento.Nombre]]] = "Departamento de " + departamento.Etiqueta
	}
}

// ------------------------------------------------------------ API del paquete

// ColumnasModelo devuelve una copia del orden de las variables del vector.
func ColumnasModelo() ([]string, error) {
	tablas, err := cargarTablas()
	if err != nil {
		return nil, err
	}
	return append([]string(nil), tablas.columnas...), nil
}

// EtiquetaVariable devuelve el texto en español de una variable del modelo
// (p. ej. te_distrito → "Tasa histórica del distrito"); si no la conoce,
// devuelve el propio nombre.
func EtiquetaVariable(variable string) string {
	tablas, err := cargarTablas()
	if err != nil {
		return variable
	}
	if etiqueta, ok := tablas.etiquetaVariables[variable]; ok {
		return etiqueta
	}
	return variable
}

// ObtenerCatalogo devuelve el catálogo de GET /catalogos. Es compartido: quien
// lo reciba no debe modificarlo.
func ObtenerCatalogo() (*Catalogo, error) {
	tablas, err := cargarTablas()
	if err != nil {
		return nil, err
	}
	return tablas.catalogo, nil
}

// reemplazoTildes quita tildes y diéresis y convierte la Ñ en N, como en los
// nombres normalizados del catálogo.
var reemplazoTildes = strings.NewReplacer(
	"Á", "A", "À", "A", "Ä", "A", "Â", "A",
	"É", "E", "È", "E", "Ë", "E", "Ê", "E",
	"Í", "I", "Ì", "I", "Ï", "I", "Î", "I",
	"Ó", "O", "Ò", "O", "Ö", "O", "Ô", "O",
	"Ú", "U", "Ù", "U", "Ü", "U", "Û", "U",
	"Ñ", "N", "Ç", "C",
)

// NormalizarTerritorio lleva un texto a la forma de los nombres del catálogo:
// mayúsculas, sin tildes (Ñ → N) y con los espacios repetidos colapsados.
// Así "Datem del Marañón" y "DATEM DEL MARANON" son el mismo territorio.
func NormalizarTerritorio(texto string) string {
	return reemplazoTildes.Replace(strings.Join(strings.Fields(strings.ToUpper(texto)), " "))
}

// CodificarPersona valida la persona y arma el vector de variables con las
// mismas reglas que src/construir_dataset.py (referencia:
// construir_vector de src/verificar_codificacion.py). Devuelve
// *ErrorValidacion si algún dato no es válido.
func CodificarPersona(persona Persona) (*PersonaCodificada, error) {
	tablas, err := cargarTablas()
	if err != nil {
		return nil, err
	}
	return tablas.codificar(persona)
}

func (t *codTablas) codificar(persona Persona) (*PersonaCodificada, error) {
	normalizada := PersonaNormalizada{
		Edad:              persona.Edad,
		Sexo:              NormalizarTerritorio(persona.Sexo),
		Departamento:      NormalizarTerritorio(persona.Departamento),
		Provincia:         NormalizarTerritorio(persona.Provincia),
		Distrito:          NormalizarTerritorio(persona.Distrito),
		Fabricante:        NormalizarTerritorio(persona.Fabricante),
		FechaPrimeraDosis: strings.TrimSpace(persona.FechaPrimeraDosis),
	}
	for _, campo := range []struct{ nombre, valor string }{
		{"sexo", normalizada.Sexo}, {"departamento", normalizada.Departamento},
		{"provincia", normalizada.Provincia}, {"distrito", normalizada.Distrito},
		{"fabricante", normalizada.Fabricante}, {"fecha_primera_dosis", normalizada.FechaPrimeraDosis},
	} {
		if campo.valor == "" {
			return nil, errorCampo(campo.nombre, "falta el campo %q", campo.nombre)
		}
	}

	edad := persona.Edad
	if math.IsNaN(edad) || edad < t.edadMin || edad > t.edadMax {
		return nil, errorCampo("edad", "la edad debe estar entre %g y %g años, llegó %g", t.edadMin, t.edadMax, edad)
	}
	if !slices.Contains(t.sexos, normalizada.Sexo) {
		return nil, errorCampo("sexo", "sexo inválido %q: usa %s", persona.Sexo, strings.Join(t.sexos, " o "))
	}
	indiceFabricante, ok := t.fabColumna[normalizada.Fabricante]
	if !ok {
		return nil, errorCampo("fabricante", "fabricante inválido %q: usa %s", persona.Fabricante, strings.Join(t.fabricantes, ", "))
	}
	fecha, err := time.Parse(formatoFecha, normalizada.FechaPrimeraDosis)
	if err != nil {
		return nil, errorCampo("fecha_primera_dosis", "fecha_primera_dosis debe tener el formato AAAA-MM-DD, llegó %q", persona.FechaPrimeraDosis)
	}
	if fecha.Before(t.inicio) || fecha.After(t.corte) {
		return nil, errorCampo("fecha_primera_dosis", "fecha_primera_dosis debe estar entre %s y %s, llegó %s",
			t.inicio.Format(formatoFecha), t.corte.Format(formatoFecha), normalizada.FechaPrimeraDosis)
	}
	normalizada.FechaPrimeraDosis = fecha.Format(formatoFecha)

	claveProv, claveDist, err := t.validarTerritorio(normalizada)
	if err != nil {
		return nil, err
	}

	vector := make([]float64, len(t.columnas))
	fijar := func(columna string, valor float64) { vector[t.indice[columna]] = valor }
	fijar("edad", edad)
	fijar("edad_imputada", 0)
	if normalizada.Sexo == t.sexoValor1 {
		vector[t.indice["sexo_masculino"]] = 1
	}
	fijar("dias_desde_inicio", math.Max(0, math.Round(fecha.Sub(t.inicio).Hours()/24)))
	mes := float64(fecha.Month())
	fijar("mes_sin", math.Sin(2*math.Pi*mes/12))
	fijar("mes_cos", math.Cos(2*math.Pi*mes/12))
	for _, grupo := range t.grupos {
		if grupo.desde <= edad && edad < grupo.hasta {
			vector[grupo.indiceColumna] = 1
			normalizada.GrupoEtario = grupo.grupo
		}
	}
	vector[indiceFabricante] = 1
	vector[t.depColumna[normalizada.Departamento]] = 1

	// Territorio fuera de las tablas: te = prior y ruralidad del departamento
	// (no ocurre con el catálogo actual, que se valida al cargar).
	teProvincia, ok := t.teProvincia[claveProv]
	if !ok {
		teProvincia = t.teDefectoProv
	}
	teDistrito, ok := t.teDistrito[claveDist]
	if !ok {
		teDistrito = t.teDefectoDist
	}
	pctRural, ok := t.pctProvincia[claveProv]
	zonaRural := t.zonaProvincia[claveProv]
	if !ok {
		pctRural = t.depPctDefecto[normalizada.Departamento]
		zonaRural = t.depZonaDefecto[normalizada.Departamento]
	}
	fijar("te_provincia", teProvincia)
	fijar("te_distrito", teDistrito)
	fijar("pct_rural_provincia", pctRural)
	fijar("zona_rural", zonaRural)
	normalizada.ZonaRural = zonaRural == 1

	return &PersonaCodificada{
		Vector:  vector,
		Persona: normalizada,
		Contexto: ContextoPersona{
			Distrito:     t.contextos[claveDist],
			Provincia:    t.contextos[claveProv],
			Departamento: t.contextos[normalizada.Departamento],
			Nacional:     t.nacional,
		},
	}, nil
}

// validarTerritorio comprueba la cascada departamento → provincia → distrito
// contra el catálogo y devuelve las claves "DEP|PROV" y "DEP|PROV|DIST".
func (t *codTablas) validarTerritorio(persona PersonaNormalizada) (string, string, error) {
	if _, ok := t.contextos[persona.Departamento]; !ok {
		return "", "", errorCampo("departamento", "el departamento %q no existe", persona.Departamento)
	}
	claveProv := persona.Departamento + "|" + persona.Provincia
	if _, ok := t.contextos[claveProv]; !ok {
		if otros := t.departamentosDe[persona.Provincia]; len(otros) > 0 {
			return "", "", errorCampo("provincia", "la provincia %q no pertenece al departamento %q (está en %s)",
				persona.Provincia, persona.Departamento, strings.Join(otros, ", "))
		}
		return "", "", errorCampo("provincia", "la provincia %q no existe en el departamento %q", persona.Provincia, persona.Departamento)
	}
	claveDist := claveProv + "|" + persona.Distrito
	if _, ok := t.contextos[claveDist]; !ok {
		return "", "", errorCampo("distrito", "el distrito %q no existe en la provincia %q (%s)", persona.Distrito, persona.Provincia, persona.Departamento)
	}
	return claveProv, claveDist, nil
}
