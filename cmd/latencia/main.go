// Programa latencia: mide el tiempo de respuesta de un endpoint HTTP (por
// defecto /predict de la API) con N peticiones y escribe el detalle en CSV y el
// resumen (mediana, p95, p99, mínimo, máximo, errores y origen de cada
// respuesta) en JSON. Las peticiones de calentamiento no se registran. Como
// /predict exige JWT, usa -token o hace login primero con -correo y -contrasena.
//
// Con -variar <campo> cada petición lleva un cuerpo distinto (y por tanto una
// clave de caché distinta), lo que permite medir el cálculo sin caché; repetir
// la misma corrida mide la caché. -concurrencia reparte las peticiones medidas
// entre varias goroutines.
package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"sync"
	"time"
)

// umbralMs es el requisito de latencia de la API (mediana < 100 ms).
const umbralMs = 100.0

// muestra es el resultado de una petición.
type muestra struct {
	peticion     int
	milisegundos float64
	estado       int    // código HTTP; 0 si la petición no llegó a responder
	origen       string // campo "origen" de la respuesta (calculo, cache, mongodb); vacío si no lo trae
}

// resumen se guarda en latencia_resumen.json.
type resumen struct {
	URL          string  `json:"url"`
	Metodo       string  `json:"metodo"`
	Peticiones   int     `json:"peticiones"`
	Exitosas     int     `json:"exitosas"`
	MedianaMs    float64 `json:"mediana_ms"`
	P95Ms        float64 `json:"p95_ms"`
	P99Ms        float64 `json:"p99_ms"`
	MinimoMs     float64 `json:"minimo_ms"`
	MaximoMs     float64 `json:"maximo_ms"`
	Errores      int     `json:"errores"`
	UmbralMs     float64 `json:"umbral_ms"`
	CumpleCienMs bool    `json:"cumple_100ms"`
	// Origenes cuenta las respuestas exitosas por su campo "origen".
	Origenes     map[string]int `json:"origenes,omitempty"`
	Concurrencia int            `json:"concurrencia,omitempty"`
	Variar       string         `json:"variar,omitempty"`
	// ResolucionRelojMs es el paso típico del reloj monotónico: en Windows suele
	// ser ~0,5 ms, así que las latencias de pocos ms quedan cuantizadas a ese paso.
	ResolucionRelojMs float64 `json:"resolucion_reloj_ms,omitempty"`
}

// medir envía calentamiento+n peticiones con el mismo cuerpo, una tras otra, y
// devuelve las n últimas medidas. Si token no está vacío se envía como
// Authorization: Bearer.
func medir(cliente *http.Client, url, metodo, token string, cuerpo []byte, n, calentamiento int) []muestra {
	cuerpos := make([][]byte, calentamiento+n)
	for indice := range cuerpos {
		cuerpos[indice] = cuerpo
	}
	return medirCuerpos(cliente, url, metodo, token, cuerpos, calentamiento, 1)
}

// medirCuerpos envía cuerpos[i] en la petición i. Las calentamiento primeras
// van en serie y no se registran; las demás se reparten entre concurrencia
// goroutines. Cada goroutine escribe solo en la posición de su petición, así
// que no hace falta mutex.
func medirCuerpos(cliente *http.Client, url, metodo, token string, cuerpos [][]byte, calentamiento, concurrencia int) []muestra {
	if calentamiento > len(cuerpos) {
		calentamiento = len(cuerpos)
	}
	for indice := 0; indice < calentamiento; indice++ {
		enviar(cliente, url, metodo, token, cuerpos[indice])
	}
	muestras := make([]muestra, len(cuerpos)-calentamiento)
	if concurrencia < 1 {
		concurrencia = 1
	}
	indices := make(chan int)
	var grupo sync.WaitGroup
	for trabajador := 0; trabajador < concurrencia; trabajador++ {
		grupo.Add(1)
		go func() {
			defer grupo.Done()
			for indice := range indices {
				m := enviar(cliente, url, metodo, token, cuerpos[calentamiento+indice])
				m.peticion = indice + 1
				muestras[indice] = m
			}
		}()
	}
	for indice := range muestras {
		indices <- indice
	}
	close(indices)
	grupo.Wait()
	return muestras
}

// enviar hace una petición y mide desde antes de enviarla hasta terminar de
// leer la respuesta. El campo "origen" se extrae después de medir.
func enviar(cliente *http.Client, url, metodo, token string, cuerpo []byte) muestra {
	peticion, err := http.NewRequest(metodo, url, bytes.NewReader(cuerpo))
	estado := 0
	var contenido []byte
	inicio := time.Now()
	if err == nil {
		peticion.Header.Set("Content-Type", "application/json")
		if token != "" {
			peticion.Header.Set("Authorization", "Bearer "+token)
		}
		var respuesta *http.Response
		if respuesta, err = cliente.Do(peticion); err == nil {
			contenido, _ = io.ReadAll(respuesta.Body) // incluye la descarga completa en el tiempo
			respuesta.Body.Close()
			estado = respuesta.StatusCode
		}
	}
	milisegundos := float64(time.Since(inicio).Microseconds()) / 1000
	var datos struct {
		Origen string `json:"origen"`
	}
	_ = json.Unmarshal(contenido, &datos)
	return muestra{milisegundos: milisegundos, estado: estado, origen: datos.Origen}
}

// generarCuerpos devuelve total cuerpos. Sin campo, todos son iguales a base.
// Con campo, el cuerpo i cambia ese campo de nivel superior según su tipo:
// una fecha AAAA-MM-DD avanza i días, un número suma i×paso y en un arreglo de
// números se suma i×paso al primer elemento. Así cada petición tiene una
// entrada distinta (y una clave de caché distinta) de forma reproducible.
func generarCuerpos(base []byte, campo string, paso float64, total int) ([][]byte, error) {
	cuerpos := make([][]byte, total)
	if campo == "" {
		for indice := range cuerpos {
			cuerpos[indice] = base
		}
		return cuerpos, nil
	}
	var original map[string]json.RawMessage
	if err := json.Unmarshal(base, &original); err != nil {
		return nil, fmt.Errorf("el cuerpo no es un objeto JSON: %w", err)
	}
	valor, existe := original[campo]
	if !existe {
		return nil, fmt.Errorf("el cuerpo no tiene el campo %q", campo)
	}
	variar, err := variador(valor, paso)
	if err != nil {
		return nil, fmt.Errorf("campo %q: %w", campo, err)
	}
	for indice := range cuerpos {
		copia := make(map[string]json.RawMessage, len(original))
		for clave, contenido := range original {
			copia[clave] = contenido
		}
		if copia[campo], err = variar(indice); err != nil {
			return nil, fmt.Errorf("campo %q: %w", campo, err)
		}
		if cuerpos[indice], err = json.Marshal(copia); err != nil {
			return nil, err
		}
	}
	return cuerpos, nil
}

// variador devuelve la función que produce el valor del campo para la
// petición i según el tipo del valor original.
func variador(valor json.RawMessage, paso float64) (func(int) (json.RawMessage, error), error) {
	var texto string
	if json.Unmarshal(valor, &texto) == nil {
		fecha, err := time.Parse("2006-01-02", texto)
		if err != nil {
			return nil, fmt.Errorf("solo se varían textos con fecha AAAA-MM-DD, llegó %q", texto)
		}
		return func(indice int) (json.RawMessage, error) {
			return json.Marshal(fecha.AddDate(0, 0, indice).Format("2006-01-02"))
		}, nil
	}
	var numero float64
	if json.Unmarshal(valor, &numero) == nil {
		return func(indice int) (json.RawMessage, error) {
			return json.RawMessage(strconv.FormatFloat(numero+float64(indice)*paso, 'f', -1, 64)), nil
		}, nil
	}
	var numeros []float64
	if json.Unmarshal(valor, &numeros) == nil && len(numeros) > 0 {
		return func(indice int) (json.RawMessage, error) {
			copia := append([]float64(nil), numeros...)
			copia[0] += float64(indice) * paso
			return json.Marshal(copia)
		}, nil
	}
	return nil, fmt.Errorf("solo se varían fechas, números o arreglos de números")
}

// urlLogin deriva la URL de POST /auth/login a partir de la URL medida
// (mismo esquema y host; con el prefijo /api si se mide a través de nginx).
func urlLogin(destino string) (string, error) {
	enlace, err := url.Parse(destino)
	if err != nil || enlace.Host == "" {
		return "", fmt.Errorf("URL inválida %q", destino)
	}
	ruta := "/auth/login"
	if len(enlace.Path) >= 4 && enlace.Path[:4] == "/api" {
		ruta = "/api" + ruta
	}
	return (&url.URL{Scheme: enlace.Scheme, Host: enlace.Host, Path: ruta}).String(), nil
}

// iniciarSesion hace POST /auth/login y devuelve el token.
func iniciarSesion(cliente *http.Client, direccion, correo, contrasena string) (string, error) {
	cuerpo, err := json.Marshal(map[string]string{"correo": correo, "contrasena": contrasena})
	if err != nil {
		return "", err
	}
	respuesta, err := cliente.Post(direccion, "application/json", bytes.NewReader(cuerpo))
	if err != nil {
		return "", fmt.Errorf("no se pudo iniciar sesión en %s: %w", direccion, err)
	}
	defer respuesta.Body.Close()
	var datos struct {
		Token string `json:"token"`
		Error string `json:"error"`
	}
	if err := json.NewDecoder(respuesta.Body).Decode(&datos); err != nil {
		return "", fmt.Errorf("respuesta de login inválida (estado %d): %w", respuesta.StatusCode, err)
	}
	if respuesta.StatusCode != http.StatusOK || datos.Token == "" {
		return "", fmt.Errorf("el login respondió %d: %s", respuesta.StatusCode, datos.Error)
	}
	return datos.Token, nil
}

// percentil usa el método del rango más cercano sobre una lista ordenada.
func percentil(ordenados []float64, p float64) float64 {
	if len(ordenados) == 0 {
		return 0
	}
	posicion := int(math.Ceil(p/100*float64(len(ordenados)))) - 1
	if posicion < 0 {
		posicion = 0
	}
	return ordenados[posicion]
}

// resumir calcula las estadísticas con las peticiones exitosas (2xx); las
// demás cuentan como errores.
func resumir(muestras []muestra, url, metodo string) resumen {
	r := resumen{URL: url, Metodo: metodo, Peticiones: len(muestras), UmbralMs: umbralMs}
	var tiempos []float64
	for _, m := range muestras {
		if m.estado >= 200 && m.estado < 300 {
			tiempos = append(tiempos, m.milisegundos)
			if m.origen != "" {
				if r.Origenes == nil {
					r.Origenes = map[string]int{}
				}
				r.Origenes[m.origen]++
			}
		}
	}
	r.Exitosas = len(tiempos)
	r.Errores = r.Peticiones - r.Exitosas
	if len(tiempos) == 0 {
		return r
	}
	sort.Float64s(tiempos)
	n := len(tiempos)
	if n%2 == 1 {
		r.MedianaMs = tiempos[n/2]
	} else {
		r.MedianaMs = (tiempos[n/2-1] + tiempos[n/2]) / 2
	}
	r.P95Ms = percentil(tiempos, 95)
	r.P99Ms = percentil(tiempos, 99)
	r.MinimoMs = tiempos[0]
	r.MaximoMs = tiempos[n-1]
	r.CumpleCienMs = r.MedianaMs < umbralMs && r.Exitosas == r.Peticiones
	return r
}

// guardar escribe el CSV de detalle y el JSON de resumen junto a él. Sin
// nombre usa latencia_api.csv y latencia_resumen.json (formato del PC4); con
// nombre, <nombre>.csv y <nombre>.json.
func guardar(carpeta, nombre string, muestras []muestra, r resumen) error {
	if err := os.MkdirAll(carpeta, 0o755); err != nil {
		return fmt.Errorf("no se pudo crear la carpeta de salida: %w", err)
	}
	archivoCSV, archivoJSON := "latencia_api.csv", "latencia_resumen.json"
	if nombre != "" {
		archivoCSV, archivoJSON = nombre+".csv", nombre+".json"
	}
	var csv bytes.Buffer
	csv.WriteString("peticion,milisegundos,estado,origen\n")
	for _, m := range muestras {
		fmt.Fprintf(&csv, "%d,%.3f,%d,%s\n", m.peticion, m.milisegundos, m.estado, m.origen)
	}
	if err := os.WriteFile(filepath.Join(carpeta, archivoCSV), csv.Bytes(), 0o644); err != nil {
		return err
	}
	contenido, err := json.MarshalIndent(r, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(carpeta, archivoJSON), append(contenido, '\n'), 0o644)
}

func main() {
	url := flag.String("url", "http://localhost:8080/predict", "URL del endpoint a medir")
	n := flag.Int("n", 30, "número de peticiones medidas")
	calentamiento := flag.Int("calentamiento", 3, "peticiones previas que no se registran")
	cuerpo := flag.String("cuerpo", "data/prueba/predicciones.json", "archivo JSON enviado como cuerpo")
	metodo := flag.String("metodo", http.MethodPost, "método HTTP")
	carpeta := flag.String("salida", "reports/pc4", "carpeta de salida (para pruebas usa un nombre que empiece por prueba)")
	token := flag.String("token", os.Getenv("API_TOKEN"), "JWT ya emitido (env API_TOKEN); si falta y hay -correo, se hace login")
	correo := flag.String("correo", os.Getenv("LATENCIA_CORREO"), "correo para POST /auth/login antes de medir (env LATENCIA_CORREO)")
	contrasena := flag.String("contrasena", os.Getenv("LATENCIA_CONTRASENA"), "contraseña para el login (env LATENCIA_CONTRASENA)")
	nombre := flag.String("nombre", "", "prefijo de los archivos de salida (<nombre>.csv y <nombre>.json); vacío = latencia_api.csv y latencia_resumen.json")
	variar := flag.String("variar", "", "campo del cuerpo que cambia en cada petición (fecha +1 día, número o primer elemento de un arreglo +paso) para evitar la caché")
	paso := flag.Float64("paso", 0.001, "incremento por petición de -variar para números y arreglos")
	concurrencia := flag.Int("concurrencia", 1, "goroutines que envían las peticiones medidas (el calentamiento va en serie)")
	flag.Parse()

	if *n < 1 || *concurrencia < 1 {
		fmt.Println("Error: -n y -concurrencia deben ser al menos 1")
		os.Exit(1)
	}
	datos, err := os.ReadFile(*cuerpo)
	if err != nil {
		fmt.Println("Error al leer el cuerpo (genéralo con: mise run data:prueba):", err)
		os.Exit(1)
	}
	cuerpos, err := generarCuerpos(datos, *variar, *paso, *calentamiento+*n)
	if err != nil {
		fmt.Println("Error al preparar los cuerpos:", err)
		os.Exit(1)
	}

	cliente := &http.Client{Timeout: 10 * time.Second}
	if *token == "" && *correo != "" {
		direccion, err := urlLogin(*url)
		if err == nil {
			*token, err = iniciarSesion(cliente, direccion, *correo, *contrasena)
		}
		if err != nil {
			fmt.Println("Error:", err)
			os.Exit(1)
		}
		fmt.Printf("Sesión iniciada como %s\n", *correo)
	}
	if *token == "" {
		fmt.Println("Aviso: sin -token ni -correo; la API responderá 401 si exige autenticación")
	}

	fmt.Printf("Midiendo %s %s: %d peticiones (+%d de calentamiento), concurrencia %d, variar %q\n",
		*metodo, *url, *n, *calentamiento, *concurrencia, *variar)
	muestras := medirCuerpos(cliente, *url, *metodo, *token, cuerpos, *calentamiento, *concurrencia)
	r := resumir(muestras, *url, *metodo)
	r.Concurrencia, r.Variar = *concurrencia, *variar
	r.ResolucionRelojMs = float64(resolucionReloj(50, 50_000_000).Microseconds()) / 1000
	fmt.Printf("Exitosas %d/%d | errores %d | mediana %.2f ms | p95 %.2f ms | p99 %.2f ms | mín %.2f ms | máx %.2f ms | cumple < 100 ms: %t\n",
		r.Exitosas, r.Peticiones, r.Errores, r.MedianaMs, r.P95Ms, r.P99Ms, r.MinimoMs, r.MaximoMs, r.CumpleCienMs)
	fmt.Printf("Origen de las respuestas exitosas: %s\n", textoOrigenes(r.Origenes))
	fmt.Printf("Resolución del reloj monotónico: %.3f ms\n", r.ResolucionRelojMs)

	if err := guardar(*carpeta, *nombre, muestras, r); err != nil {
		fmt.Println("Error al guardar:", err)
		os.Exit(1)
	}
	fmt.Println("Resultados guardados en", *carpeta)
	if r.Exitosas == 0 {
		fmt.Println("Error: ninguna petición respondió con éxito; ¿está levantada la API?")
		os.Exit(1)
	}
}

// resolucionReloj estima el paso del reloj monotónico: lee time.Since hasta
// observar muestras cambios (o agotar maxLecturas) y devuelve la mediana de los
// saltos. Devuelve 0 si no observó ningún cambio.
func resolucionReloj(muestras, maxLecturas int) time.Duration {
	inicio := time.Now()
	anterior := time.Since(inicio)
	var saltos []time.Duration
	for lectura := 0; lectura < maxLecturas && len(saltos) < muestras; lectura++ {
		actual := time.Since(inicio)
		if actual != anterior {
			saltos = append(saltos, actual-anterior)
			anterior = actual
		}
	}
	if len(saltos) == 0 {
		return 0
	}
	sort.Slice(saltos, func(i, j int) bool { return saltos[i] < saltos[j] })
	return saltos[len(saltos)/2]
}

// textoOrigenes formatea el conteo por origen en orden alfabético.
func textoOrigenes(origenes map[string]int) string {
	if len(origenes) == 0 {
		return "sin campo origen"
	}
	claves := make([]string, 0, len(origenes))
	for clave := range origenes {
		claves = append(claves, clave)
	}
	sort.Strings(claves)
	texto := ""
	for indice, clave := range claves {
		if indice > 0 {
			texto += ", "
		}
		texto += fmt.Sprintf("%s=%d", clave, origenes[clave])
	}
	return texto
}
