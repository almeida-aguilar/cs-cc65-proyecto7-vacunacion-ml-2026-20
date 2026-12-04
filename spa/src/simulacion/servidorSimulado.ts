// Servidor simulado: responde con los ejemplos del contrato TB2 para poder
// desarrollar la SPA sin backend. Solo se carga con VITE_USAR_SIMULACION=1.

import { construirRuta, type OpcionesPedir, type RespuestaCruda } from '../api/cliente.ts'
import type {
  PeticionEntrenamiento,
  PeticionLogin,
  PeticionPersona,
  PeticionPrediccionLote,
  Rol,
  Usuario,
} from '../api/tipos.ts'
import { logsSimulados } from './clusterSimulado.ts'
import * as ejemplos from './ejemplos.ts'
import {
  ejecucionesSimuladas,
  iniciarEntrenamientoSimulado,
  metricasEjecucionSimulada,
  metricasSimuladas,
} from './entrenamientoSimulado.ts'
import { publicarSimulado } from './eventosSimulados.ts'
import {
  catalogosSimulados,
  ErrorValidacionSimulada,
  predecirLoteSimulado,
  predecirPersonaSimulada,
  territoriosSimulados,
} from './impactoSimulado.ts'

const LATENCIA_SIMULADA_MS = 250
const LIMITE_LOGIN_POR_MINUTO = 10
const PREFIJO_TOKEN = 'simulado.'

/** Usuarios de prueba del contrato (cmd/seed). */
const USUARIOS: Record<string, { nombre: string; rol: Rol }> = {
  'ivan.almeida@correo.pe': { nombre: 'Iván Almeida', rol: 'admin' },
  'camila.ibarra@correo.pe': { nombre: 'Camila Ibarra', rol: 'admin' },
  'franz.toledo@correo.pe': { nombre: 'Franz Toledo', rol: 'admin' },
  'analista@correo.pe': { nombre: 'Analista de prueba', rol: 'analista' },
}

const intentosLogin: number[] = []

function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toUpperCase())
    .join('')
}

function codificarToken(usuario: Usuario): string {
  return PREFIJO_TOKEN + btoa(encodeURIComponent(JSON.stringify(usuario)))
}

function decodificarToken(token: string | null): Usuario | null {
  if (!token?.startsWith(PREFIJO_TOKEN)) return null
  try {
    return JSON.parse(decodeURIComponent(atob(token.slice(PREFIJO_TOKEN.length)))) as Usuario
  } catch {
    return null
  }
}

function responder(estado: number, cuerpo: unknown, cabeceras: Record<string, string> = {}): RespuestaCruda {
  const texto = cuerpo === undefined ? '' : JSON.stringify(cuerpo)
  return {
    status: estado,
    headers: { get: (nombre) => cabeceras[nombre] ?? null },
    text: () => Promise.resolve(texto),
  }
}

const error = (estado: number, mensaje: string, cabeceras?: Record<string, string>) =>
  responder(estado, { error: mensaje }, cabeceras)

function iniciarSesion(peticion: PeticionLogin): RespuestaCruda {
  const ahora = Date.now()
  while (intentosLogin.length > 0 && ahora - (intentosLogin[0] ?? 0) > 60_000) intentosLogin.shift()
  if (intentosLogin.length >= LIMITE_LOGIN_POR_MINUTO) {
    return error(429, 'demasiados intentos de inicio de sesión', { 'Retry-After': '60' })
  }
  intentosLogin.push(ahora)

  const correo = peticion.correo.trim().toLowerCase()
  const registrado = USUARIOS[correo]
  if (!registrado || peticion.contrasena.length === 0) {
    return error(401, 'correo o contraseña incorrectos')
  }
  if (peticion.rol === 'admin' && registrado.rol !== 'admin') {
    return error(403, 'tu usuario no tiene rol administrador')
  }
  // En simulación el rol de la sesión es el elegido en «Ingresar como».
  const usuario: Usuario = {
    correo,
    nombre: registrado.nombre,
    rol: peticion.rol ?? registrado.rol,
    iniciales: iniciales(registrado.nombre),
  }
  const expira = new Date(ahora + 8 * 3600 * 1000).toISOString()
  return responder(200, { token: codificarToken(usuario), expira, usuario })
}

/** Responde 200 con el resultado o 400 con el mensaje de validación. */
function conValidacion(calcular: () => unknown): RespuestaCruda {
  try {
    return responder(200, calcular())
  } catch (causa) {
    if (causa instanceof ErrorValidacionSimulada) return error(400, causa.message)
    throw causa
  }
}

const RUTAS_SOLO_ADMIN = [/^\/train$/, /^\/metrics$/, /^\/ejecuciones/, /^\/admin\//]

/** Atiende una petición como lo haría la API real (códigos y cuerpos del contrato). */
export async function responderSimulado(
  ruta: string,
  opciones: OpcionesPedir,
  token: string | null,
): Promise<RespuestaCruda> {
  await new Promise((resolver) => setTimeout(resolver, LATENCIA_SIMULADA_MS))
  const metodo = opciones.metodo ?? 'GET'
  const clave = `${metodo} ${ruta}`

  if (clave === 'GET /health') return responder(200, ejemplos.salud)
  if (clave === 'POST /auth/login') return iniciarSesion(opciones.cuerpo as PeticionLogin)

  const usuario = decodificarToken(token)
  if (!usuario) return error(401, 'token ausente o inválido')
  if (RUTAS_SOLO_ADMIN.some((patron) => patron.test(ruta)) && usuario.rol !== 'admin') {
    return error(403, 'se requiere rol administrador')
  }

  const ejecucionMetricas = /^\/ejecuciones\/([^/]+)\/metricas$/.exec(ruta)
  if (metodo === 'GET' && ejecucionMetricas) {
    const id = decodeURIComponent(ejecucionMetricas[1] ?? '')
    const encontrada = metricasEjecucionSimulada(id)
    return encontrada ? responder(200, encontrada) : error(404, `no existe la ejecución "${id}"`)
  }

  switch (clave) {
    case 'GET /auth/yo':
      return responder(200, { usuario })
    case 'GET /catalogos':
      return responder(200, catalogosSimulados())
    case 'POST /predict/persona':
      return conValidacion(() => {
        const resultado = predecirPersonaSimulada(opciones.cuerpo as PeticionPersona)
        const { factores: _f, contexto: _c, ejecucion_id: _e, ...datos } = resultado
        publicarSimulado('prediccion', datos)
        return resultado
      })
    case 'POST /predict':
      return conValidacion(() => {
        const resultado = predecirLoteSimulado(opciones.cuerpo as PeticionPrediccionLote)
        const { total, positivas, umbral, latencia_ms } = resultado
        publicarSimulado('prediccion_lote', { total, positivas, umbral, latencia_ms })
        return resultado
      })
    case 'GET /impacto/resumen':
      return responder(200, ejemplos.resumenImpacto)
    case 'GET /impacto/territorios':
      return conValidacion(() => territoriosSimulados(opciones.parametros ?? {}))
    case 'POST /train': {
      const resultado = iniciarEntrenamientoSimulado(opciones.cuerpo as PeticionEntrenamiento | undefined)
      return responder(resultado.estado, resultado.cuerpo)
    }
    case 'GET /ejecuciones':
      return responder(200, { items: ejecucionesSimuladas(Number(opciones.parametros?.limite ?? 20)) })
    case 'GET /metrics':
      return responder(200, metricasSimuladas())
    case 'GET /admin/logs':
      return responder(200, { items: logsSimulados(Number(opciones.parametros?.limite ?? 200)) })
    case 'GET /admin/escalamiento':
      return responder(200, { items: ejemplos.escalamiento })
    default:
      return error(404, `ruta no encontrada en la simulación: ${metodo} ${construirRuta(ruta, opciones.parametros)}`)
  }
}

/** Usuario dueño de un token simulado (lo usa el WebSocket simulado). */
export function usuarioDeTokenSimulado(token: string | null): Usuario | null {
  return decodificarToken(token)
}
