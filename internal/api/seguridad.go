package api

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/almacen"
	"github.com/almeida-aguilar/cs-cc65-proyecto7-vacunacion-ml-2026-20/internal/seguridad"
)

// Valores por defecto de la seguridad (docs/contrato_api_tb2.md, sección 2).
const (
	LimitePeticionesPorDefecto = 600 // por IP y minuto, todas las rutas
	LimiteLoginPorDefecto      = 10  // por IP y minuto, POST /auth/login
)

// OrigenesPorDefecto son los orígenes CORS admitidos si no se configuran
// otros: la SPA servida por nginx (3000) y el servidor de desarrollo de Vite (5173).
var OrigenesPorDefecto = []string{"http://localhost:3000", "http://localhost:5173"}

// tiempoConsultaUsuario limita la búsqueda del usuario en el repositorio.
const tiempoConsultaUsuario = 3 * time.Second

// nivelAcceso es lo que exige una ruta.
type nivelAcceso int

const (
	accesoPublico     nivelAcceso = iota // sin token
	accesoAutenticado                    // analista o admin
	accesoAdmin                          // solo admin
)

// reglaAcceso asocia una ruta (exacta o prefijo terminado en "/") a un nivel.
type reglaAcceso struct {
	metodo string // vacío = cualquier método
	ruta   string
	nivel  nivelAcceso
}

// reglasAcceso es la tabla del contrato. Incluye rutas que todavía no existen
// (issues #49, #50 y #53) para que nazcan protegidas: cualquier ruta que no
// figure aquí exige un token válido (analista o admin), y las de
// administración ya quedan reservadas al rol admin.
var reglasAcceso = []reglaAcceso{
	{http.MethodGet, "/health", accesoPublico},
	{http.MethodGet, "/docs", accesoPublico},
	{http.MethodGet, "/openapi.yaml", accesoPublico},
	{http.MethodPost, "/auth/login", accesoPublico},
	{"", "/train", accesoAdmin},
	{"", "/metrics", accesoAdmin},
	{"", "/ejecuciones", accesoAdmin},
	{"", "/ejecuciones/", accesoAdmin},
	{"", "/admin", accesoAdmin},
	{"", "/admin/", accesoAdmin},
	// TB2 #49
	{http.MethodGet, "/catalogos", accesoAutenticado},
	{http.MethodPost, "/predict/persona", accesoAutenticado},
	// TB2 #50: impacto e historial de predicciones (analista o admin). Las
	// ejecuciones y /admin/* ya quedan cubiertas arriba (solo admin).
	{http.MethodGet, "/impacto/", accesoAutenticado},
	{http.MethodGet, "/predicciones", accesoAutenticado},
}

// nivelDeRuta busca la regla que aplica; por defecto se exige autenticación.
func nivelDeRuta(metodo, ruta string) nivelAcceso {
	if metodo == http.MethodOptions {
		return accesoPublico // preflight CORS: lo responde conCORS
	}
	for _, regla := range reglasAcceso {
		if regla.metodo != "" && regla.metodo != metodo {
			continue
		}
		coincide := ruta == regla.ruta
		if strings.HasSuffix(regla.ruta, "/") {
			coincide = strings.HasPrefix(ruta, regla.ruta)
		}
		if coincide {
			return regla.nivel
		}
	}
	return accesoAutenticado
}

// claveClaims guarda los claims verificados en el contexto de la petición.
type claveClaims struct{}

// claimsDe devuelve los claims del usuario autenticado (nil en rutas públicas).
func claimsDe(ctx context.Context) *seguridad.Claims {
	claims, _ := ctx.Value(claveClaims{}).(*seguridad.Claims)
	return claims
}

// conSeguridad compone los middlewares: CORS (el más externo, para que la SPA
// pueda leer también los 401/403/429), límite por IP y autenticación por ruta.
func (s *Servidor) conSeguridad(siguiente http.Handler) http.Handler {
	return s.conCORS(s.conLimite(s.conAutenticacion(siguiente)))
}

// origenPermitido indica si el origen está en ORIGENES_PERMITIDOS.
func (s *Servidor) origenPermitido(origen string) bool {
	_, ok := s.origenesCORS[origen]
	return ok
}

// conCORS responde solo a los orígenes permitidos (nada de "*"). Siempre añade
// Vary: Origin para que ningún proxy o caché sirva la respuesta de un origen a otro.
func (s *Servidor) conCORS(siguiente http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Add("Vary", "Origin")
		origen := r.Header.Get("Origin")
		permitido := origen != "" && s.origenPermitido(origen)
		if permitido {
			w.Header().Set("Access-Control-Allow-Origin", origen)
			w.Header().Set("Access-Control-Expose-Headers", "X-Latencia-ms, Retry-After")
		}
		if r.Method != http.MethodOptions {
			siguiente.ServeHTTP(w, r)
			return
		}
		inicio := time.Now()
		if origen != "" && !permitido {
			fallo(w, http.StatusForbidden, "origen no permitido por CORS", inicio)
			return
		}
		if permitido {
			w.Header().Add("Vary", "Access-Control-Request-Method")
			w.Header().Add("Vary", "Access-Control-Request-Headers")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
			w.Header().Set("Access-Control-Max-Age", "600")
		}
		w.WriteHeader(http.StatusNoContent)
	})
}

// conLimite aplica el límite general por IP y uno más estricto en el login.
// El limitador solo toma un mutex un instante: /predict no espera nada lento.
func (s *Servidor) conLimite(siguiente http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := seguridad.IPCliente(r, s.opciones.ConfiarProxy)
		permitido, espera := s.limiteGeneral.Permitir(ip)
		if permitido && r.Method == http.MethodPost && r.URL.Path == "/auth/login" {
			permitido, espera = s.limiteLogin.Permitir(ip)
		}
		if !permitido {
			segundos := seguridad.SegundosReintento(espera)
			w.Header().Set("Retry-After", strconv.Itoa(segundos))
			fallo(w, http.StatusTooManyRequests,
				"demasiadas peticiones: intenta de nuevo en "+strconv.Itoa(segundos)+" s", time.Now())
			return
		}
		siguiente.ServeHTTP(w, r)
	})
}

// tokenDe extrae el token de la cabecera Authorization: Bearer. Solo en /ws se
// acepta además ?token=, porque el navegador no deja poner cabeceras en un
// WebSocket; en el resto se rechaza para que el token no acabe en los logs.
func tokenDe(r *http.Request) string {
	cabecera := r.Header.Get("Authorization")
	if prefijo := "bearer "; len(cabecera) > len(prefijo) && strings.EqualFold(cabecera[:len(prefijo)], prefijo) {
		return strings.TrimSpace(cabecera[len(prefijo):])
	}
	if r.URL.Path == "/ws" {
		return r.URL.Query().Get("token")
	}
	return ""
}

// conAutenticacion verifica el token y el rol según reglasAcceso. La
// verificación es HMAC en memoria (sin consultar la base de datos).
func (s *Servidor) conAutenticacion(siguiente http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		nivel := nivelDeRuta(r.Method, r.URL.Path)
		if nivel == accesoPublico {
			siguiente.ServeHTTP(w, r)
			return
		}
		inicio := time.Now()
		token := tokenDe(r)
		if token == "" {
			noAutenticado(w, mensajeSinToken, inicio)
			return
		}
		claims, err := s.firmador.Verificar(token)
		if errors.Is(err, seguridad.ErrTokenExpirado) {
			noAutenticado(w, "el token expiró: inicia sesión de nuevo", inicio)
			return
		}
		if err != nil || !almacen.RolValido(claims.Rol) {
			noAutenticado(w, "token inválido", inicio)
			return
		}
		if nivel == accesoAdmin && claims.Rol != almacen.RolAdmin {
			fallo(w, http.StatusForbidden, "tu rol no tiene acceso a esta ruta (requiere admin)", inicio)
			return
		}
		siguiente.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), claveClaims{}, claims)))
	})
}

// noAutenticado responde 401 con WWW-Authenticate, como pide RFC 6750.
func noAutenticado(w http.ResponseWriter, mensaje string, inicio time.Time) {
	w.Header().Set("WWW-Authenticate", `Bearer realm="api"`)
	fallo(w, http.StatusUnauthorized, mensaje, inicio)
}

// ------------------------------------------------------------- /auth/login

type peticionLogin struct {
	Correo     string `json:"correo"`
	Contrasena string `json:"contrasena"`
	Rol        string `json:"rol"`
}

// usuarioPublico es lo que la API muestra de un usuario (nunca el hash).
type usuarioPublico struct {
	Correo    string `json:"correo"`
	Nombre    string `json:"nombre"`
	Rol       string `json:"rol"`
	Iniciales string `json:"iniciales"`
}

type respuestaLogin struct {
	Token   string         `json:"token"`
	Expira  time.Time      `json:"expira"`
	Usuario usuarioPublico `json:"usuario"`
}

type respuestaYo struct {
	Usuario usuarioPublico `json:"usuario"`
}

// mensajeSinToken evita "<" y ">": el codificador JSON los escaparía como <.
const mensajeSinToken = "falta el token de acceso: envía la cabecera Authorization: Bearer y el token de /auth/login"

// mensajeCredenciales es el mismo para correo inexistente y contraseña
// incorrecta: así no se puede averiguar qué correos están registrados.
const mensajeCredenciales = "correo o contraseña incorrectos"

// login atiende POST /auth/login: verifica la contraseña con bcrypt y emite
// un JWT con el rol pedido (si el usuario lo tiene).
func (s *Servidor) login(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	var peticion peticionLogin
	if err := decodificar(w, r, &peticion, false); err != nil {
		fallo(w, http.StatusBadRequest, err.Error(), inicio)
		return
	}
	peticion.Correo = almacen.NormalizarCorreo(peticion.Correo)
	if peticion.Correo == "" || peticion.Contrasena == "" {
		fallo(w, http.StatusBadRequest, "correo y contrasena son obligatorios", inicio)
		return
	}
	if peticion.Rol != "" && !almacen.RolValido(peticion.Rol) {
		fallo(w, http.StatusBadRequest, `rol debe ser "analista" o "admin"`, inicio)
		return
	}

	ctx, cancelar := context.WithTimeout(r.Context(), tiempoConsultaUsuario)
	defer cancelar()
	usuario, err := s.repo.UsuarioPorCorreo(ctx, peticion.Correo)
	switch {
	case errors.Is(err, almacen.ErrNoEncontrado):
		seguridad.CompararSinUsuario(peticion.Contrasena) // mismo tiempo que con usuario
		fallo(w, http.StatusUnauthorized, mensajeCredenciales, inicio)
		return
	case err != nil:
		s.log("no se pudo consultar el usuario %q: %v", peticion.Correo, err)
		fallo(w, http.StatusServiceUnavailable, "no se pudo consultar el usuario, intenta de nuevo", inicio)
		return
	}
	if !seguridad.CompararContrasena(usuario.HashContrasena, peticion.Contrasena) {
		fallo(w, http.StatusUnauthorized, mensajeCredenciales, inicio)
		return
	}

	// El rol del token es el pedido en «Ingresar como»: un admin puede entrar
	// como analista (menos privilegios), pero un analista no como admin.
	rol := usuario.Rol
	if peticion.Rol == almacen.RolAdmin && usuario.Rol != almacen.RolAdmin {
		fallo(w, http.StatusForbidden, "tu usuario no tiene rol administrador", inicio)
		return
	}
	if peticion.Rol != "" {
		rol = peticion.Rol
	}
	token, expira, err := s.firmador.Emitir(usuario.Correo, usuario.Nombre, rol)
	if err != nil {
		fallo(w, http.StatusInternalServerError, "no se pudo emitir el token", inicio)
		return
	}
	responder(w, http.StatusOK, respuestaLogin{
		Token:   token,
		Expira:  expira,
		Usuario: nuevoUsuarioPublico(usuario.Correo, usuario.Nombre, rol),
	}, inicio)
}

// yo atiende GET /auth/yo con los datos del token (sin consultar la base).
func (s *Servidor) yo(w http.ResponseWriter, r *http.Request) {
	inicio := time.Now()
	claims := claimsDe(r.Context())
	if claims == nil {
		noAutenticado(w, mensajeSinToken, inicio)
		return
	}
	responder(w, http.StatusOK, respuestaYo{Usuario: nuevoUsuarioPublico(claims.Sub, claims.Nombre, claims.Rol)}, inicio)
}

func nuevoUsuarioPublico(correo, nombre, rol string) usuarioPublico {
	return usuarioPublico{Correo: correo, Nombre: nombre, Rol: rol, Iniciales: iniciales(nombre, correo)}
}

// iniciales toma la primera letra del primer y del último nombre ("Analista de
// Salud" → "AS"); con un solo nombre, solo su inicial; sin nombre, la del correo.
func iniciales(nombre, correo string) string {
	palabras := strings.Fields(nombre)
	if len(palabras) == 0 {
		palabras = []string{correo}
	}
	primera := func(palabra string) string {
		for _, letra := range palabra {
			if unicode.IsLetter(letra) || unicode.IsDigit(letra) {
				return string(unicode.ToUpper(letra))
			}
		}
		return ""
	}
	resultado := primera(palabras[0])
	if len(palabras) > 1 {
		resultado += primera(palabras[len(palabras)-1])
	}
	return resultado
}
