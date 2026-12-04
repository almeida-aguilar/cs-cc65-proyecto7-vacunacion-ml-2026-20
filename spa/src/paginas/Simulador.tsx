import { Gauge } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useCatalogos, usePredecirPersona } from '../api/consultas.ts'
import type { PeticionPersona } from '../api/tipos.ts'
import { useAutenticacion } from '../autenticacion/useAutenticacion.ts'
import { BloqueConsulta, Esqueleto } from '../componentes/EstadoConsulta.tsx'
import { Pagina } from '../componentes/Pagina.tsx'
import { Tarjeta } from '../componentes/Tarjeta.tsx'
import { unirClases } from '../componentes/clases.ts'
import { textoError } from '../utilidades/errores.ts'
import { textoOrigenDetallado } from '../utilidades/textos.ts'
import { ContextoZona } from './simulador/ContextoZona.tsx'
import { FormularioPersona } from './simulador/FormularioPersona.tsx'
import { HistorialSesion } from './simulador/HistorialSesion.tsx'
import { agregarAlHistorial, useHistorialSesion } from './simulador/historialSesion.ts'
import { PrediccionLote } from './simulador/PrediccionLote.tsx'
import { ResultadoPrediccion } from './simulador/ResultadoPrediccion.tsx'
import { aValores, valoresIniciales, type ValoresPersona } from './simulador/validacionPersona.ts'

function ResultadoVacio({ texto }: { texto: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-[10px] bg-bg px-6 py-12 text-center">
      <Gauge className="size-8 text-subtle" aria-hidden="true" />
      <p className="max-w-[360px] text-[13px] text-muted">{texto}</p>
    </div>
  )
}

/** Pantalla 03 · Simulador de riesgo individual. */
export function Simulador() {
  const { usuario } = useAutenticacion()
  const correo = usuario?.correo ?? ''
  const catalogos = useCatalogos()
  const prediccion = usePredecirPersona()
  const historial = useHistorialSesion()
  const propias = useMemo(() => historial.filter((entrada) => entrada.correo === correo), [historial, correo])

  // Al cargar una consulta del historial se vuelve a montar el formulario con esos valores.
  const [cargados, setCargados] = useState<{ version: number; valores: ValoresPersona } | null>(null)

  const calcular = (peticion: PeticionPersona) => {
    prediccion.mutate(peticion, {
      onSuccess: (respuesta) => agregarAlHistorial(correo, peticion, respuesta),
    })
  }

  const cargar = (peticion: PeticionPersona) => {
    setCargados((anterior) => ({ version: (anterior?.version ?? 0) + 1, valores: aValores(peticion) }))
    prediccion.reset()
    window.document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const resultado = prediccion.data
  const errorApi = prediccion.isError ? textoError(prediccion.error) : null

  return (
    <Pagina
      titulo="Simulador de riesgo individual"
      subtitulo="Probabilidad de que una persona no regrese por su 2.ª dosis"
    >
      <div className="mx-auto max-w-[1200px] space-y-5">
        <div className="grid items-start gap-5 min-[1150px]:grid-cols-[minmax(0,370px)_minmax(0,1fr)]">
          <Tarjeta
            titulo="Datos de la persona"
            subtitulo="Con estos datos la API arma las 50 variables del modelo (tasas por zona, grupo de edad, mes, etc.)"
          >
            <BloqueConsulta
              consulta={catalogos}
              esqueleto={<Esqueleto filas={7} alto="h-11" />}
              esVacio={(datos) => datos.departamentos.length === 0}
              mensajeVacio="El catálogo de territorios está vacío; no se puede simular todavía."
            >
              {(datos) => (
                <FormularioPersona
                  key={cargados?.version ?? 0}
                  catalogo={datos}
                  valoresIniciales={cargados?.valores ?? valoresIniciales(datos)}
                  enviando={prediccion.isPending}
                  errorApi={errorApi}
                  alEnviar={calcular}
                  alLimpiar={() => prediccion.reset()}
                />
              )}
            </BloqueConsulta>
          </Tarjeta>

          <div className="min-w-0 space-y-5">
            <Tarjeta
              titulo="Resultado"
              subtitulo={resultado ? `Respuesta de la API · ${textoOrigenDetallado(resultado.origen)}` : 'Respuesta de la API'}
              aria-busy={prediccion.isPending}
            >
              <div aria-live="polite" className={unirClases('transition-opacity', prediccion.isPending && 'opacity-50')}>
                {resultado ? (
                  <ResultadoPrediccion resultado={resultado} />
                ) : prediccion.isPending ? (
                  <Esqueleto filas={5} alto="h-6" />
                ) : (
                  <ResultadoVacio
                    texto={
                      errorApi
                        ? 'No se pudo calcular el riesgo. Revisa el mensaje bajo el formulario y vuelve a intentarlo.'
                        : 'Completa los datos de la persona y pulsa «Calcular riesgo» para ver su probabilidad de no volver por la 2.ª dosis.'
                    }
                  />
                )}
              </div>
            </Tarjeta>

            <Tarjeta titulo="Contexto de su zona" subtitulo="Tasa de deserción observada en el registro histórico">
              {resultado ? (
                <ContextoZona resultado={resultado} />
              ) : (
                <p className="text-[13px] text-muted">Aparecerá al calcular el riesgo de una persona.</p>
              )}
            </Tarjeta>
          </div>
        </div>

        <PrediccionLote />
        <HistorialSesion correo={correo} entradas={propias} alCargar={cargar} />
      </div>
    </Pagina>
  )
}
