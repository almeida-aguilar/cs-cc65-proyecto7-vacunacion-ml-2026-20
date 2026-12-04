// Funciones por endpoint del contrato TB2. Cada una usa `pedir`.

import { pedir } from './cliente.ts'
import type {
  ParametrosTerritorios,
  PeticionEntrenamiento,
  PeticionLogin,
  PeticionPersona,
  PeticionPrediccionLote,
  RespuestaCatalogos,
  RespuestaEjecuciones,
  RespuestaEntrenamiento,
  RespuestaEscalamiento,
  RespuestaLogin,
  RespuestaLogs,
  RespuestaMetricas,
  RespuestaMetricasEjecucion,
  RespuestaPrediccionLote,
  RespuestaPrediccionPersona,
  RespuestaSalud,
  RespuestaTerritorios,
  RespuestaYo,
  ResumenImpacto,
} from './tipos.ts'

export const api = {
  iniciarSesion: (peticion: PeticionLogin) =>
    pedir<RespuestaLogin>('/auth/login', { metodo: 'POST', cuerpo: peticion }),
  yo: () => pedir<RespuestaYo>('/auth/yo'),
  salud: () => pedir<RespuestaSalud>('/health'),
  catalogos: () => pedir<RespuestaCatalogos>('/catalogos'),
  predecirPersona: (peticion: PeticionPersona) =>
    pedir<RespuestaPrediccionPersona>('/predict/persona', { metodo: 'POST', cuerpo: peticion }),
  predecirLote: (peticion: PeticionPrediccionLote) =>
    pedir<RespuestaPrediccionLote>('/predict', { metodo: 'POST', cuerpo: peticion }),
  resumenImpacto: () => pedir<ResumenImpacto>('/impacto/resumen'),
  territorios: (parametros: ParametrosTerritorios) =>
    pedir<RespuestaTerritorios>('/impacto/territorios', { parametros: { ...parametros } }),
  entrenar: (peticion: PeticionEntrenamiento) =>
    pedir<RespuestaEntrenamiento>('/train', { metodo: 'POST', cuerpo: peticion }),
  ejecuciones: (limite = 20) => pedir<RespuestaEjecuciones>('/ejecuciones', { parametros: { limite } }),
  metricasEjecucion: (id: string) =>
    pedir<RespuestaMetricasEjecucion>(`/ejecuciones/${encodeURIComponent(id)}/metricas`),
  metricas: () => pedir<RespuestaMetricas>('/metrics'),
  logs: (limite = 200) => pedir<RespuestaLogs>('/admin/logs', { parametros: { limite } }),
  escalamiento: () => pedir<RespuestaEscalamiento>('/admin/escalamiento'),
}
