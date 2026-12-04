package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestMedirContraServidor(t *testing.T) {
	var recibidas atomic.Int32
	servidor := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		recibidas.Add(1)
		cuerpo, _ := io.ReadAll(r.Body)
		if r.Method != http.MethodPost || string(cuerpo) != `{"filas":[[1,2]]}` {
			http.Error(w, "petición inesperada", http.StatusBadRequest)
			return
		}
		time.Sleep(2 * time.Millisecond)
		w.Write([]byte(`{"probabilidad":0.5}`))
	}))
	defer servidor.Close()

	muestras := medir(servidor.Client(), servidor.URL, http.MethodPost, "", []byte(`{"filas":[[1,2]]}`), 10, 3)
	if len(muestras) != 10 {
		t.Fatalf("se esperaban 10 muestras, hay %d", len(muestras))
	}
	if recibidas.Load() != 13 {
		t.Errorf("el servidor recibió %d peticiones, se esperaban 13 (10 + 3 de calentamiento)", recibidas.Load())
	}
	for _, m := range muestras {
		if m.estado != http.StatusOK || m.milisegundos < 2 {
			t.Errorf("muestra inesperada: %+v", m)
		}
	}

	r := resumir(muestras, servidor.URL, http.MethodPost)
	if r.Exitosas != 10 || !r.CumpleCienMs || r.MedianaMs > r.P95Ms || r.MinimoMs > r.MaximoMs {
		t.Errorf("resumen inconsistente: %+v", r)
	}

	carpeta := filepath.Join(t.TempDir(), "prueba")
	if err := guardar(carpeta, "", muestras, r); err != nil {
		t.Fatalf("guardar: %v", err)
	}
	csv, err := os.ReadFile(filepath.Join(carpeta, "latencia_api.csv"))
	if err != nil {
		t.Fatalf("falta el CSV: %v", err)
	}
	lineas := strings.Split(strings.TrimSpace(string(csv)), "\n")
	if lineas[0] != "peticion,milisegundos,estado,origen" || len(lineas) != 11 {
		t.Errorf("CSV inesperado: cabecera %q, %d líneas", lineas[0], len(lineas))
	}
	contenido, err := os.ReadFile(filepath.Join(carpeta, "latencia_resumen.json"))
	if err != nil {
		t.Fatalf("falta el resumen: %v", err)
	}
	var leido resumen
	if err := json.Unmarshal(contenido, &leido); err != nil || leido.Peticiones != 10 {
		t.Errorf("resumen JSON inválido: %v %+v", err, leido)
	}
}

func TestResumirNoCumpleSiHayErrores(t *testing.T) {
	muestras := []muestra{{1, 5, 200, ""}, {2, 6, 500, ""}, {3, 7, 0, ""}}
	r := resumir(muestras, "u", "POST")
	if r.Exitosas != 1 || r.CumpleCienMs {
		t.Errorf("con errores no debe cumplir: %+v", r)
	}
	if vacio := resumir(nil, "u", "POST"); vacio.Exitosas != 0 || vacio.CumpleCienMs {
		t.Errorf("sin muestras no debe cumplir: %+v", vacio)
	}
}

func TestResumirNoCumpleSiEsLento(t *testing.T) {
	r := resumir([]muestra{{1, 150, 200, ""}, {2, 200, 200, ""}}, "u", "POST")
	if r.CumpleCienMs {
		t.Errorf("mediana de 175 ms no cumple: %+v", r)
	}
}

func TestPercentil(t *testing.T) {
	valores := make([]float64, 100)
	for indice := range valores {
		valores[indice] = float64(indice + 1)
	}
	if p := percentil(valores, 95); p != 95 {
		t.Errorf("p95 = %v, se esperaba 95", p)
	}
	if p := percentil(nil, 95); p != 0 {
		t.Errorf("p95 de lista vacía = %v, se esperaba 0", p)
	}
}

func TestMedirServidorCaido(t *testing.T) {
	servidor := httptest.NewServer(http.NotFoundHandler())
	url := servidor.URL
	servidor.Close()
	muestras := medir(&http.Client{Timeout: time.Second}, url, http.MethodPost, "", nil, 2, 0)
	if len(muestras) != 2 || muestras[0].estado != 0 {
		t.Errorf("con el servidor caído el estado debe ser 0: %+v", muestras)
	}
}

// Con -correo/-contrasena se hace login y el token viaja en cada petición.
func TestLoginYTokenEnLasPeticiones(t *testing.T) {
	var sinToken atomic.Int32
	servidor := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/auth/login":
			var datos map[string]string
			_ = json.NewDecoder(r.Body).Decode(&datos)
			if datos["correo"] != "analista@correo.pe" || datos["contrasena"] != "clave" {
				w.WriteHeader(http.StatusUnauthorized)
				w.Write([]byte(`{"error":"correo o contraseña incorrectos"}`))
				return
			}
			w.Write([]byte(`{"token":"tok-123"}`))
		case "/predict":
			if r.Header.Get("Authorization") != "Bearer tok-123" {
				sinToken.Add(1)
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			w.Write([]byte(`{}`))
		}
	}))
	defer servidor.Close()

	direccion, err := urlLogin(servidor.URL + "/predict")
	if err != nil || direccion != servidor.URL+"/auth/login" {
		t.Fatalf("URL de login inesperada: %q (%v)", direccion, err)
	}
	if detras, _ := urlLogin("http://localhost:3000/api/predict"); detras != "http://localhost:3000/api/auth/login" {
		t.Errorf("detrás de nginx el login debía usar /api: %q", detras)
	}
	if _, err := iniciarSesion(servidor.Client(), direccion, "analista@correo.pe", "mala"); err == nil || !strings.Contains(err.Error(), "401") {
		t.Errorf("con contraseña incorrecta debía fallar con 401: %v", err)
	}
	token, err := iniciarSesion(servidor.Client(), direccion, "analista@correo.pe", "clave")
	if err != nil || token != "tok-123" {
		t.Fatalf("login: %q, %v", token, err)
	}
	muestras := medir(servidor.Client(), servidor.URL+"/predict", http.MethodPost, token, []byte(`{}`), 3, 1)
	if r := resumir(muestras, "u", "POST"); r.Exitosas != 3 || sinToken.Load() != 0 {
		t.Errorf("todas las peticiones debían llevar el token: %+v, sin token %d", r, sinToken.Load())
	}
}

// Con -variar cada cuerpo cambia el campo indicado según su tipo y el resto
// queda igual; sin campo todos los cuerpos son el original.
func TestGenerarCuerpos(t *testing.T) {
	persona := []byte(`{"edad":48,"sexo":"FEMENINO","fecha_primera_dosis":"2022-01-28"}`)
	cuerpos, err := generarCuerpos(persona, "fecha_primera_dosis", 0.001, 3)
	if err != nil {
		t.Fatalf("generarCuerpos: %v", err)
	}
	fechas := map[string]bool{}
	for indice, cuerpo := range cuerpos {
		var datos map[string]any
		if err := json.Unmarshal(cuerpo, &datos); err != nil {
			t.Fatalf("cuerpo %d inválido: %v", indice, err)
		}
		if datos["edad"] != 48.0 || datos["sexo"] != "FEMENINO" {
			t.Errorf("el cuerpo %d cambió otros campos: %s", indice, cuerpo)
		}
		fechas[datos["fecha_primera_dosis"].(string)] = true
	}
	if !fechas["2022-01-28"] || !fechas["2022-01-29"] || !fechas["2022-01-30"] {
		t.Errorf("fechas inesperadas: %v", fechas)
	}

	entrada, err := generarCuerpos([]byte(`{"entrada":[48,1,0]}`), "entrada", 0.5, 3)
	if err != nil || string(entrada[2]) != `{"entrada":[49,1,0]}` {
		t.Errorf("arreglo: %s, %v", entrada[2], err)
	}
	numero, err := generarCuerpos([]byte(`{"edad":10}`), "edad", 2, 2)
	if err != nil || string(numero[1]) != `{"edad":12}` {
		t.Errorf("número: %s, %v", numero[1], err)
	}
	iguales, err := generarCuerpos(persona, "", 1, 2)
	if err != nil || string(iguales[1]) != string(persona) {
		t.Errorf("sin campo los cuerpos deben ser el original: %s, %v", iguales[1], err)
	}
	for _, caso := range []struct{ cuerpo, campo string }{
		{`{"edad":1}`, "falta"}, {`[1,2]`, "edad"}, {`{"sexo":"F"}`, "sexo"}, {`{"vacio":[]}`, "vacio"},
	} {
		if _, err := generarCuerpos([]byte(caso.cuerpo), caso.campo, 1, 1); err == nil {
			t.Errorf("se esperaba error con %s y campo %q", caso.cuerpo, caso.campo)
		}
	}
}

// Con concurrencia cada petición medida se registra una sola vez, en su
// posición, y se cuenta el origen y los errores de las respuestas.
func TestMedirCuerposConcurrenteYOrigen(t *testing.T) {
	var recibidas atomic.Int32
	vistos := make(chan string, 64)
	servidor := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		recibidas.Add(1)
		cuerpo, _ := io.ReadAll(r.Body)
		vistos <- string(cuerpo)
		if string(cuerpo) == `{"i":7}` {
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		origen := "calculo"
		if len(cuerpo)%2 == 0 {
			origen = "cache"
		}
		w.Write([]byte(`{"origen":"` + origen + `"}`))
	}))
	defer servidor.Close()

	cuerpos := make([][]byte, 22)
	for indice := range cuerpos {
		cuerpos[indice] = []byte(`{"i":` + strconv.Itoa(indice) + `}`)
	}
	muestras := medirCuerpos(servidor.Client(), servidor.URL, http.MethodPost, "", cuerpos, 2, 4)
	if len(muestras) != 20 || recibidas.Load() != 22 {
		t.Fatalf("muestras %d, recibidas %d; se esperaban 20 y 22", len(muestras), recibidas.Load())
	}
	close(vistos)
	unicos := map[string]bool{}
	for cuerpo := range vistos {
		unicos[cuerpo] = true
	}
	if len(unicos) != 22 {
		t.Errorf("cada cuerpo debía enviarse una vez, hubo %d distintos", len(unicos))
	}
	for indice, m := range muestras {
		if m.peticion != indice+1 {
			t.Errorf("la muestra %d tiene número %d", indice, m.peticion)
		}
	}
	r := resumir(muestras, servidor.URL, http.MethodPost)
	// {"i":7} es la petición medida 6 (tras 2 de calentamiento) y responde 429.
	if r.Errores != 1 || r.Exitosas != 19 || muestras[5].estado != http.StatusTooManyRequests {
		t.Errorf("errores inesperados: %+v", r)
	}
	// Cada respuesta exitosa trae "calculo" o "cache" según la longitud del cuerpo.
	if r.Origenes["cache"]+r.Origenes["calculo"] != 19 || r.P99Ms < r.P95Ms {
		t.Errorf("origenes o percentiles inconsistentes: %+v", r)
	}
	if texto := textoOrigenes(map[string]int{"cache": 2, "calculo": 1}); texto != "cache=2, calculo=1" {
		t.Errorf("textoOrigenes = %q", texto)
	}
	if texto := textoOrigenes(nil); texto != "sin campo origen" {
		t.Errorf("textoOrigenes(nil) = %q", texto)
	}

	carpeta := filepath.Join(t.TempDir(), "prueba")
	if err := guardar(carpeta, "prueba_persona", muestras, r); err != nil {
		t.Fatalf("guardar con nombre: %v", err)
	}
	for _, archivo := range []string{"prueba_persona.csv", "prueba_persona.json"} {
		if _, err := os.Stat(filepath.Join(carpeta, archivo)); err != nil {
			t.Errorf("falta %s: %v", archivo, err)
		}
	}
}

// La resolución del reloj es positiva y pequeña (en Linux ~ns, en Windows ~0,5 ms).
func TestResolucionReloj(t *testing.T) {
	paso := resolucionReloj(20, 50_000_000)
	if paso <= 0 || paso > 20*time.Millisecond {
		t.Errorf("resolución del reloj inesperada: %v", paso)
	}
	if cero := resolucionReloj(5, 0); cero != 0 {
		t.Errorf("sin lecturas debía devolver 0: %v", cero)
	}
}
