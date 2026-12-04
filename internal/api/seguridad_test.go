package api

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/almacen"
	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/seguridad"
	"github.com/gorilla/websocket"
)

// contrasenaDePrueba es la de los usuarios sembrados en estas pruebas.
const contrasenaDePrueba = "vacunarisk2026"

// servidorConUsuarios crea una API con un admin y un analista en memoria.
func servidorConUsuarios(t *testing.T, opciones Opciones) *Servidor {
	t.Helper()
	repo := almacen.NuevaMemoria()
	for _, usuario := range []almacen.Usuario{
		{Correo: "camila.ibarra@correo.pe", Nombre: "Camila Ibarra", Rol: almacen.RolAdmin},
		{Correo: "analista@correo.pe", Nombre: "Analista de Salud", Rol: almacen.RolAnalista},
	} {
		hash, err := seguridad.HashContrasena(contrasenaDePrueba)
		if err != nil {
			t.Fatal(err)
		}
		usuario.HashContrasena = hash
		if err := repo.InsertarUsuario(context.Background(), &usuario); err != nil {
			t.Fatal(err)
		}
	}
	opciones.Repo, opciones.Log = repo, silencio
	if opciones.SecretoJWT == nil {
		opciones.SecretoJWT = []byte(secretoDePrueba)
	}
	servidor, err := NuevoServidor(opciones)
	if err != nil {
		t.Fatalf("NuevoServidor: %v", err)
	}
	t.Cleanup(servidor.Cerrar)
	return servidor
}

// iniciarSesion hace POST /auth/login y devuelve la respuesta cruda.
func iniciarSesion(t *testing.T, servidor *Servidor, correo, contrasena, rol string) *httptest.ResponseRecorder {
	t.Helper()
	cuerpo, _ := json.Marshal(peticionLogin{Correo: correo, Contrasena: contrasena, Rol: rol})
	return peticionConToken(t, servidor, "POST", "/auth/login", string(cuerpo), "")
}

func mensajeDeError(t *testing.T, respuesta *httptest.ResponseRecorder) string {
	t.Helper()
	var cuerpo errorAPI
	if err := json.Unmarshal(respuesta.Body.Bytes(), &cuerpo); err != nil {
		t.Fatalf("se esperaba un JSON de error: %v (%s)", err, respuesta.Body.String())
	}
	return cuerpo.Error
}

func TestLoginCorrecto(t *testing.T) {
	servidor := servidorConUsuarios(t, Opciones{})
	respuesta := iniciarSesion(t, servidor, "  Camila.Ibarra@correo.pe", contrasenaDePrueba, "admin")
	if respuesta.Code != http.StatusOK {
		t.Fatalf("estado %d: %s", respuesta.Code, respuesta.Body.String())
	}
	var sesion respuestaLogin
	if err := json.Unmarshal(respuesta.Body.Bytes(), &sesion); err != nil {
		t.Fatalf("JSON inválido: %v", err)
	}
	esperado := usuarioPublico{Correo: "camila.ibarra@correo.pe", Nombre: "Camila Ibarra", Rol: "admin", Iniciales: "CI"}
	if sesion.Usuario != esperado || sesion.Token == "" {
		t.Errorf("sesión inesperada: %+v", sesion)
	}
	if faltan := time.Until(sesion.Expira); faltan < 7*time.Hour || faltan > 8*time.Hour+time.Second {
		t.Errorf("el token debía durar 8 h por defecto, faltan %v", faltan)
	}
	if strings.Contains(respuesta.Body.String(), "hash") || strings.Contains(respuesta.Body.String(), "$2a$") {
		t.Error("la respuesta no debe incluir el hash de la contraseña")
	}

	// GET /auth/yo devuelve el mismo usuario.
	yo := peticionConToken(t, servidor, "GET", "/auth/yo", "", sesion.Token)
	var datos respuestaYo
	if err := json.Unmarshal(yo.Body.Bytes(), &datos); err != nil || yo.Code != http.StatusOK || datos.Usuario != esperado {
		t.Errorf("/auth/yo: estado %d, %+v (%v)", yo.Code, datos, err)
	}
	// El token sirve para las rutas de admin.
	if metricas := peticionConToken(t, servidor, "GET", "/metrics", "", sesion.Token); metricas.Code != http.StatusOK {
		t.Errorf("/metrics con token de admin: estado %d", metricas.Code)
	}
}

func TestLoginSinRolUsaElDelUsuarioYAdminPuedeEntrarComoAnalista(t *testing.T) {
	servidor := servidorConUsuarios(t, Opciones{})
	var sesion respuestaLogin
	_ = json.Unmarshal(iniciarSesion(t, servidor, "analista@correo.pe", contrasenaDePrueba, "").Body.Bytes(), &sesion)
	if sesion.Usuario.Rol != almacen.RolAnalista || sesion.Usuario.Iniciales != "AS" {
		t.Errorf("sin rol pedido debía usarse el del usuario: %+v", sesion.Usuario)
	}
	_ = json.Unmarshal(iniciarSesion(t, servidor, "camila.ibarra@correo.pe", contrasenaDePrueba, "analista").Body.Bytes(), &sesion)
	if sesion.Usuario.Rol != almacen.RolAnalista {
		t.Errorf("un admin que entra como analista recibe un token de analista: %+v", sesion.Usuario)
	}
	if respuesta := peticionConToken(t, servidor, "POST", "/train", "", sesion.Token); respuesta.Code != http.StatusForbidden {
		t.Errorf("con el token de analista /train debía dar 403, dio %d", respuesta.Code)
	}
}

func TestLoginIncorrectoMismoMensaje(t *testing.T) {
	servidor := servidorConUsuarios(t, Opciones{})
	contrasenaMala := iniciarSesion(t, servidor, "camila.ibarra@correo.pe", "otra", "")
	correoMalo := iniciarSesion(t, servidor, "nadie@correo.pe", contrasenaDePrueba, "")
	for nombre, respuesta := range map[string]*httptest.ResponseRecorder{"contraseña": contrasenaMala, "correo": correoMalo} {
		if respuesta.Code != http.StatusUnauthorized {
			t.Errorf("%s incorrecto: estado %d, se esperaba 401", nombre, respuesta.Code)
		}
		if mensaje := mensajeDeError(t, respuesta); mensaje != "correo o contraseña incorrectos" {
			t.Errorf("%s incorrecto: mensaje %q", nombre, mensaje)
		}
	}
	casos := map[string]string{
		"JSON roto":     `{"correo":`,
		"sin correo":    `{"contrasena":"x"}`,
		"sin clave":     `{"correo":"analista@correo.pe"}`,
		"rol inventado": `{"correo":"analista@correo.pe","contrasena":"x","rol":"root"}`,
	}
	for nombre, cuerpo := range casos {
		if respuesta := peticionConToken(t, servidor, "POST", "/auth/login", cuerpo, ""); respuesta.Code != http.StatusBadRequest {
			t.Errorf("%s: estado %d, se esperaba 400", nombre, respuesta.Code)
		}
	}
}

func TestLoginRolPedidoNoPermitido(t *testing.T) {
	servidor := servidorConUsuarios(t, Opciones{})
	respuesta := iniciarSesion(t, servidor, "analista@correo.pe", contrasenaDePrueba, "admin")
	if respuesta.Code != http.StatusForbidden {
		t.Fatalf("estado %d, se esperaba 403", respuesta.Code)
	}
	if mensaje := mensajeDeError(t, respuesta); mensaje != "tu usuario no tiene rol administrador" {
		t.Errorf("mensaje inesperado: %q", mensaje)
	}
}

func TestSinTokenOTokenInvalido(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, true, nil)
	defer servidor.Cerrar()
	otro, _ := seguridad.NuevoFirmador([]byte("otro-secreto-distinto-con-32-bytes!!"), time.Hour)
	ajeno, _, _ := otro.Emitir("a@correo.pe", "A", almacen.RolAdmin)
	casos := map[string]string{
		"sin token":       "",
		"basura":          "no-es-un-jwt",
		"otro secreto":    ajeno,
		"rol desconocido": firmarClaims(t, servidor, seguridad.Claims{Sub: "a", Rol: "root", Exp: time.Now().Add(time.Hour).Unix()}),
	}
	for nombre, token := range casos {
		for _, ruta := range []string{"/predict", "/auth/yo", "/metrics", "/ruta-futura"} {
			metodo := "GET"
			if ruta == "/predict" {
				metodo = "POST"
			}
			respuesta := peticionConToken(t, servidor, metodo, ruta, `{"entrada":[1,1]}`, token)
			if respuesta.Code != http.StatusUnauthorized {
				t.Errorf("%s en %s: estado %d, se esperaba 401", nombre, ruta, respuesta.Code)
			}
			if respuesta.Header().Get("WWW-Authenticate") == "" {
				t.Errorf("%s en %s: falta WWW-Authenticate", nombre, ruta)
			}
		}
	}
}

// firmarClaims fabrica un token con el secreto de las pruebas.
func firmarClaims(t *testing.T, servidor *Servidor, claims seguridad.Claims) string {
	t.Helper()
	token, err := servidor.firmador.Firmar(claims)
	if err != nil {
		t.Fatal(err)
	}
	return token
}

func TestTokenExpirado(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, true, nil)
	defer servidor.Cerrar()
	hace := time.Now().Add(-9 * time.Hour)
	token := firmarClaims(t, servidor, seguridad.Claims{Sub: "a@correo.pe", Nombre: "A", Rol: almacen.RolAdmin, Iat: hace.Unix(), Exp: hace.Add(8 * time.Hour).Unix()})
	respuesta := peticionConToken(t, servidor, "POST", "/predict", `{"entrada":[1,1]}`, token)
	if respuesta.Code != http.StatusUnauthorized || !strings.Contains(mensajeDeError(t, respuesta), "expiró") {
		t.Errorf("token expirado: estado %d, %s", respuesta.Code, respuesta.Body.String())
	}
}

func TestRolesPorRuta(t *testing.T) {
	servidor, _ := nuevoServidorDePrueba(t, true, nil)
	defer servidor.Cerrar()
	analista := tokenDePrueba(t, servidor, almacen.RolAnalista)
	admin := tokenDePrueba(t, servidor, almacen.RolAdmin)

	for _, caso := range []struct{ metodo, ruta string }{{"POST", "/train"}, {"GET", "/metrics"}} {
		if respuesta := peticionConToken(t, servidor, caso.metodo, caso.ruta, "", analista); respuesta.Code != http.StatusForbidden {
			t.Errorf("analista en %s: estado %d, se esperaba 403", caso.ruta, respuesta.Code)
		}
	}
	if respuesta := peticionConToken(t, servidor, "GET", "/metrics", "", admin); respuesta.Code != http.StatusOK {
		t.Errorf("admin en /metrics: estado %d, se esperaba 200", respuesta.Code)
	}
	if respuesta := peticionConToken(t, servidor, "POST", "/train", "", admin); respuesta.Code != http.StatusServiceUnavailable {
		t.Errorf("admin en /train sin nodos: estado %d, se esperaba 503 (pasó la autorización)", respuesta.Code)
	}
	for _, token := range []string{analista, admin} {
		if respuesta := peticionConToken(t, servidor, "POST", "/predict", `{"entrada":[1,1]}`, token); respuesta.Code != http.StatusOK {
			t.Errorf("/predict con token válido: estado %d", respuesta.Code)
		}
	}
	for _, ruta := range []string{"/health", "/docs", "/openapi.yaml"} {
		if respuesta := peticionConToken(t, servidor, "GET", ruta, "", ""); respuesta.Code != http.StatusOK {
			t.Errorf("%s es pública: estado %d", ruta, respuesta.Code)
		}
	}
}

// La tabla de acceso ya cubre las rutas futuras del contrato.
func TestTablaDeAccesoDelContrato(t *testing.T) {
	casos := []struct {
		metodo, ruta string
		nivel        nivelAcceso
	}{
		{"GET", "/health", accesoPublico},
		{"GET", "/docs", accesoPublico},
		{"GET", "/openapi.yaml", accesoPublico},
		{"POST", "/auth/login", accesoPublico},
		{"OPTIONS", "/train", accesoPublico},
		{"GET", "/auth/login", accesoAutenticado},
		{"GET", "/auth/yo", accesoAutenticado},
		{"POST", "/predict", accesoAutenticado},
		{"POST", "/predict/persona", accesoAutenticado},
		{"GET", "/catalogos", accesoAutenticado},
		{"GET", "/impacto/resumen", accesoAutenticado},
		{"GET", "/impacto/territorios", accesoAutenticado},
		{"GET", "/ws", accesoAutenticado},
		{"POST", "/health", accesoAutenticado},
		{"GET", "/healthz", accesoAutenticado},
		{"POST", "/train", accesoAdmin},
		{"GET", "/metrics", accesoAdmin},
		{"GET", "/ejecuciones", accesoAdmin},
		{"GET", "/ejecuciones/ej-1/metricas", accesoAdmin},
		{"GET", "/admin/logs", accesoAdmin},
		{"GET", "/admin/escalamiento", accesoAdmin},
		{"GET", "/administrar", accesoAutenticado},
	}
	for _, caso := range casos {
		if nivel := nivelDeRuta(caso.metodo, caso.ruta); nivel != caso.nivel {
			t.Errorf("%s %s: nivel %d, se esperaba %d", caso.metodo, caso.ruta, nivel, caso.nivel)
		}
	}
}

func TestLimiteEnLogin(t *testing.T) {
	servidor := servidorConUsuarios(t, Opciones{})
	for intento := 1; intento <= LimiteLoginPorDefecto; intento++ {
		if respuesta := iniciarSesion(t, servidor, "nadie@correo.pe", "x", ""); respuesta.Code != http.StatusUnauthorized {
			t.Fatalf("intento %d: estado %d, se esperaba 401", intento, respuesta.Code)
		}
	}
	respuesta := iniciarSesion(t, servidor, "analista@correo.pe", contrasenaDePrueba, "")
	if respuesta.Code != http.StatusTooManyRequests {
		t.Fatalf("el intento %d debía dar 429, dio %d", LimiteLoginPorDefecto+1, respuesta.Code)
	}
	segundos, err := strconv.Atoi(respuesta.Header().Get("Retry-After"))
	if err != nil || segundos < 1 || segundos > 60 {
		t.Errorf("Retry-After inválido: %q", respuesta.Header().Get("Retry-After"))
	}
	// El límite del login no afecta al resto de rutas de la misma IP.
	if salud := peticionConToken(t, servidor, "GET", "/health", "", ""); salud.Code != http.StatusOK {
		t.Errorf("/health tras el límite del login: estado %d", salud.Code)
	}
}

func TestLimiteGeneralPorIPYProxy(t *testing.T) {
	servidor := servidorConUsuarios(t, Opciones{LimitePeticiones: 3, ConfiarProxy: true})
	desde := func(ip string) int {
		solicitud := httptest.NewRequest("GET", "/health", nil)
		solicitud.Header.Set("X-Real-IP", ip)
		respuesta := httptest.NewRecorder()
		servidor.Handler().ServeHTTP(respuesta, solicitud)
		return respuesta.Code
	}
	for intento := 0; intento < 3; intento++ {
		if estado := desde("203.0.113.1"); estado != http.StatusOK {
			t.Fatalf("petición %d: estado %d", intento+1, estado)
		}
	}
	if estado := desde("203.0.113.1"); estado != http.StatusTooManyRequests {
		t.Errorf("la cuarta debía dar 429, dio %d", estado)
	}
	if estado := desde("203.0.113.2"); estado != http.StatusOK {
		t.Errorf("otra IP real (X-Real-IP) tiene su propio límite: estado %d", estado)
	}

	// Sin CONFIAR_PROXY, X-Real-IP se ignora y cuenta la IP de la conexión.
	directo := servidorConUsuarios(t, Opciones{LimitePeticiones: 2})
	for intento, ip := range []string{"1.1.1.1", "2.2.2.2", "3.3.3.3"} {
		solicitud := httptest.NewRequest("GET", "/health", nil)
		solicitud.Header.Set("X-Real-IP", ip)
		respuesta := httptest.NewRecorder()
		directo.Handler().ServeHTTP(respuesta, solicitud)
		if esperado := map[bool]int{true: http.StatusOK, false: http.StatusTooManyRequests}[intento < 2]; respuesta.Code != esperado {
			t.Errorf("sin proxy confiable, petición %d: estado %d, se esperaba %d", intento+1, respuesta.Code, esperado)
		}
	}
}

func TestCORS(t *testing.T) {
	servidor := servidorConUsuarios(t, Opciones{OrigenesPermitidos: []string{"http://localhost:3000"}})
	preflight := func(origen string) *httptest.ResponseRecorder {
		solicitud := httptest.NewRequest("OPTIONS", "/predict", nil)
		solicitud.Header.Set("Origin", origen)
		solicitud.Header.Set("Access-Control-Request-Method", "POST")
		solicitud.Header.Set("Access-Control-Request-Headers", "authorization, content-type")
		respuesta := httptest.NewRecorder()
		servidor.Handler().ServeHTTP(respuesta, solicitud)
		return respuesta
	}

	permitido := preflight("http://localhost:3000")
	if permitido.Code != http.StatusNoContent || permitido.Header().Get("Access-Control-Allow-Origin") != "http://localhost:3000" {
		t.Errorf("preflight permitido: estado %d, ACAO %q", permitido.Code, permitido.Header().Get("Access-Control-Allow-Origin"))
	}
	if !strings.Contains(permitido.Header().Get("Access-Control-Allow-Headers"), "Authorization") {
		t.Error("el preflight debe admitir la cabecera Authorization")
	}
	if !strings.Contains(strings.Join(permitido.Header().Values("Vary"), ","), "Origin") {
		t.Error("falta Vary: Origin")
	}

	ajeno := preflight("https://malicioso.example")
	if ajeno.Code != http.StatusForbidden || ajeno.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Errorf("preflight de origen no permitido: estado %d, ACAO %q", ajeno.Code, ajeno.Header().Get("Access-Control-Allow-Origin"))
	}

	// Petición real: el origen permitido recibe ACAO (también en los 401) y el ajeno no.
	for origen, esperado := range map[string]string{"http://localhost:3000": "http://localhost:3000", "https://malicioso.example": ""} {
		solicitud := httptest.NewRequest("GET", "/auth/yo", nil)
		solicitud.Header.Set("Origin", origen)
		respuesta := httptest.NewRecorder()
		servidor.Handler().ServeHTTP(respuesta, solicitud)
		if respuesta.Code != http.StatusUnauthorized || respuesta.Header().Get("Access-Control-Allow-Origin") != esperado {
			t.Errorf("%s: estado %d, ACAO %q, se esperaba %q", origen, respuesta.Code, respuesta.Header().Get("Access-Control-Allow-Origin"), esperado)
		}
		if !strings.Contains(strings.Join(respuesta.Header().Values("Vary"), ","), "Origin") {
			t.Errorf("%s: falta Vary: Origin", origen)
		}
	}
}

func TestWebSocketConYSinToken(t *testing.T) {
	servidor := servidorConUsuarios(t, Opciones{})
	web := httptest.NewServer(servidor.Handler())
	defer web.Close()
	base := "ws" + strings.TrimPrefix(web.URL, "http") + "/ws"

	if _, respuesta, err := websocket.DefaultDialer.Dial(base, nil); err == nil || respuesta == nil || respuesta.StatusCode != http.StatusUnauthorized {
		t.Errorf("sin token el WebSocket debía rechazarse con 401: %v", err)
	}
	if _, respuesta, err := websocket.DefaultDialer.Dial(base+"?token=falso", nil); err == nil || respuesta == nil || respuesta.StatusCode != http.StatusUnauthorized {
		t.Errorf("con token inválido el WebSocket debía rechazarse con 401: %v", err)
	}

	token := tokenDePrueba(t, servidor, almacen.RolAnalista)
	ajeno := http.Header{"Origin": []string{"https://malicioso.example"}}
	if _, respuesta, err := websocket.DefaultDialer.Dial(base+"?token="+token, ajeno); err == nil || respuesta == nil || respuesta.StatusCode != http.StatusForbidden {
		t.Errorf("desde un origen no permitido el WebSocket debía rechazarse con 403: %v", err)
	}

	permitido := http.Header{"Origin": []string{"http://localhost:3000"}}
	cliente, _, err := websocket.DefaultDialer.Dial(base+"?token="+token, permitido)
	if err != nil {
		t.Fatalf("con token válido el WebSocket debía abrirse: %v", err)
	}
	defer cliente.Close()
	_ = cliente.SetReadDeadline(time.Now().Add(5 * time.Second))
	var saludo evento
	if err := cliente.ReadJSON(&saludo); err != nil || saludo.Tipo != "conectado" {
		t.Errorf("se esperaba el evento conectado, llegó %+v (%v)", saludo, err)
	}
}

func TestIniciales(t *testing.T) {
	casos := map[[2]string]string{
		{"Camila Ibarra", ""}:        "CI",
		{"Analista de Salud", ""}:    "AS",
		{"  ivan   almeida ", ""}:    "IA",
		{"Ñusta Quispe Álvarez", ""}: "ÑÁ",
		{"Franz", ""}:                "F",
		{"", "analista@correo.pe"}:   "A",
	}
	for entrada, esperado := range casos {
		if obtenido := iniciales(entrada[0], entrada[1]); obtenido != esperado {
			t.Errorf("iniciales(%q, %q) = %q, se esperaba %q", entrada[0], entrada[1], obtenido, esperado)
		}
	}
}

func TestSecretoJWTCortoSeRechaza(t *testing.T) {
	if _, err := NuevoServidor(Opciones{Log: silencio, SecretoJWT: []byte("corto")}); err == nil {
		t.Error("un secreto JWT de menos de 32 bytes debía rechazarse")
	}
}
