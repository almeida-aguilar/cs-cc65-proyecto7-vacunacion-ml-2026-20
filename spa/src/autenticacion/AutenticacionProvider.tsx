// Proveedor de autenticación: login contra POST /auth/login, restauración con
// GET /auth/yo, cierre de sesión y cierre automático ante cualquier 401.

import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { borrarToken, guardarToken, obtenerToken } from '../api/almacenToken.ts'
import { registrarNoAutorizado } from '../api/cliente.ts'
import { api } from '../api/servicios.ts'
import type { Usuario } from '../api/tipos.ts'
import {
  ContextoAutenticacion,
  type DatosInicioSesion,
  type EstadoSesion,
  type ValorAutenticacion,
} from './contextoAutenticacion.ts'

export function AutenticacionProvider({ children }: { children: ReactNode }) {
  const clienteConsultas = useQueryClient()
  const [token, setToken] = useState<string | null>(() => obtenerToken())
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [estado, setEstado] = useState<EstadoSesion>(() => (obtenerToken() ? 'cargando' : 'anonimo'))
  const [sesionExpirada, setSesionExpirada] = useState(false)

  const limpiarSesion = useCallback(() => {
    borrarToken()
    setToken(null)
    setUsuario(null)
    setEstado('anonimo')
    clienteConsultas.clear()
  }, [clienteConsultas])

  // Cualquier 401 con token (en cualquier petición) cierra la sesión.
  useEffect(() => {
    registrarNoAutorizado(() => {
      setSesionExpirada(true)
      limpiarSesion()
    })
    return () => registrarNoAutorizado(null)
  }, [limpiarSesion])

  // Restaura la sesión guardada al cargar la página.
  useEffect(() => {
    const guardado = obtenerToken()
    if (!guardado) return
    let vigente = true
    api
      .yo()
      .then(({ usuario: restaurado }) => {
        if (!vigente) return
        setUsuario(restaurado)
        setEstado('autenticado')
      })
      .catch(() => {
        if (vigente) limpiarSesion()
      })
    return () => {
      vigente = false
    }
  }, [limpiarSesion])

  const iniciarSesion = useCallback(
    async ({ correo, contrasena, rol, recordar }: DatosInicioSesion) => {
      const respuesta = await api.iniciarSesion({ correo: correo.trim(), contrasena, rol })
      guardarToken(respuesta.token, recordar)
      clienteConsultas.clear()
      setSesionExpirada(false)
      setToken(respuesta.token)
      setUsuario(respuesta.usuario)
      setEstado('autenticado')
    },
    [clienteConsultas],
  )

  const cerrarSesion = useCallback(() => {
    setSesionExpirada(false)
    limpiarSesion()
  }, [limpiarSesion])

  const valor = useMemo<ValorAutenticacion>(
    () => ({ estado, usuario, token, sesionExpirada, iniciarSesion, cerrarSesion }),
    [estado, usuario, token, sesionExpirada, iniciarSesion, cerrarSesion],
  )

  return <ContextoAutenticacion.Provider value={valor}>{children}</ContextoAutenticacion.Provider>
}
