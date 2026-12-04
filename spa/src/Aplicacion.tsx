import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ErrorApi } from './api/cliente.ts'
import { AutenticacionProvider } from './autenticacion/AutenticacionProvider.tsx'
import { RutaConRol, RutaProtegida } from './autenticacion/RutaProtegida.tsx'
import { Layout } from './componentes/Layout.tsx'
import { Login } from './paginas/Login.tsx'
import { NoEncontrada } from './paginas/NoEncontrada.tsx'
import { PaginaPendiente } from './paginas/PaginaPendiente.tsx'
import { ProveedorWs } from './ws/ProveedorWs.tsx'

const clienteConsultas = new QueryClient({
  defaultOptions: {
    queries: {
      // No se reintentan los errores de sesión, permisos ni validación.
      retry: (intentos, causa) =>
        !(causa instanceof ErrorApi && causa.estado >= 400 && causa.estado < 500) && intentos < 2,
      refetchOnWindowFocus: false,
    },
  },
})

export function Aplicacion() {
  return (
    <QueryClientProvider client={clienteConsultas}>
      <AutenticacionProvider>
        <ProveedorWs>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route element={<RutaProtegida />}>
                <Route element={<Layout />}>
                  <Route
                    index
                    element={
                      <PaginaPendiente
                        titulo="Panel de impacto social"
                        subtitulo="Deserción de la 2.ª dosis COVID-19 en 30,6 millones de personas del Registro Nacional de Vacunación"
                        issue="#52"
                        datos="/impacto/resumen, /impacto/territorios y eventos «prediccion»"
                      />
                    }
                  />
                  <Route
                    path="simulador"
                    element={
                      <PaginaPendiente
                        titulo="Simulador de riesgo individual"
                        subtitulo="Probabilidad de que una persona no regrese por su 2.ª dosis · POST /predict"
                        issue="#52"
                        datos="/catalogos, POST /predict/persona y POST /predict (lote)"
                      />
                    }
                  />
                  <Route
                    path="entrenamiento"
                    element={
                      <RutaConRol roles={['admin']}>
                        <PaginaPendiente
                          titulo="Entrenamiento distribuido"
                          subtitulo="Regresión logística con parameter server: el coordinador suma los gradientes que envían los nodos por TCP"
                          issue="#53"
                          datos="POST /train, /ejecuciones, /metrics y eventos inicio/progreso/fin/error"
                        />
                      </RutaConRol>
                    }
                  />
                  <Route
                    path="prioridades"
                    element={
                      <PaginaPendiente
                        titulo="Prioridades para brigadas móviles"
                        subtitulo="Respuesta a la pregunta de impacto: dónde y a quién buscar primero"
                        issue="#52"
                        datos="/impacto/territorios por provincia, distrito y departamento"
                      />
                    }
                  />
                  <Route
                    path="cluster"
                    element={
                      <RutaConRol roles={['admin']}>
                        <PaginaPendiente
                          titulo="Clúster y métricas"
                          subtitulo="Panel de administración · GET /metrics cada 5 s por WebSocket"
                          issue="#53"
                          datos="/metrics, /admin/escalamiento, /admin/logs y eventos metricas/log"
                        />
                      </RutaConRol>
                    }
                  />
                  <Route path="*" element={<NoEncontrada />} />
                </Route>
              </Route>
            </Routes>
          </BrowserRouter>
        </ProveedorWs>
      </AutenticacionProvider>
    </QueryClientProvider>
  )
}
