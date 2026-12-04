import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ErrorApi } from './api/cliente.ts'
import { AutenticacionProvider } from './autenticacion/AutenticacionProvider.tsx'
import { RutaConRol, RutaProtegida } from './autenticacion/RutaProtegida.tsx'
import { Layout } from './componentes/Layout.tsx'
import { Cluster } from './paginas/Cluster.tsx'
import { Entrenamiento } from './paginas/Entrenamiento.tsx'
import { Login } from './paginas/Login.tsx'
import { NoEncontrada } from './paginas/NoEncontrada.tsx'
import { PanelImpacto } from './paginas/PanelImpacto.tsx'
import { Prioridades } from './paginas/Prioridades.tsx'
import { Simulador } from './paginas/Simulador.tsx'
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
                  <Route index element={<PanelImpacto />} />
                  <Route path="simulador" element={<Simulador />} />
                  <Route
                    path="entrenamiento"
                    element={
                      <RutaConRol roles={['admin']}>
                        <Entrenamiento />
                      </RutaConRol>
                    }
                  />
                  <Route path="prioridades" element={<Prioridades />} />
                  <Route
                    path="cluster"
                    element={
                      <RutaConRol roles={['admin']}>
                        <Cluster />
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
