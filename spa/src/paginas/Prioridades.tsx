import { Download } from 'lucide-react'
import { useState } from 'react'
import { useEtiquetasTerritorio, useResumenImpacto, useTerritorios } from '../api/consultas.ts'
import type { ParametrosTerritorios } from '../api/tipos.ts'
import { Boton } from '../componentes/Boton.tsx'
import { Campo } from '../componentes/Campo.tsx'
import { BloqueConsulta, Esqueleto } from '../componentes/EstadoConsulta.tsx'
import { Pagina } from '../componentes/Pagina.tsx'
import { Tarjeta } from '../componentes/Tarjeta.tsx'
import { unirClases } from '../componentes/clases.ts'
import { AccionesSugeridas } from './prioridades/AccionesSugeridas.tsx'
import { MIN_PERSONAS_DISTRITO } from './prioridades/criterios.ts'
import { exportarPrioridades, filasExportables } from './prioridades/exportacion.ts'
import { ListaDistritos, TablaDepartamentos, TablaProvincias } from './prioridades/TablasPrioridades.tsx'

const CANTIDADES = [5, 10, 25]
const TODOS = ''

/** Pantalla 05 · Prioridades para brigadas móviles. */
export function Prioridades() {
  const etiquetas = useEtiquetasTerritorio()
  const [departamento, setDepartamento] = useState(TODOS)
  const [cantidad, setCantidad] = useState(5)
  const filtro = departamento || undefined

  const parametrosProvincias: ParametrosTerritorios = {
    nivel: 'provincia',
    zona: 'rural',
    orden: 'por_recuperar',
    limite: cantidad,
    departamento: filtro,
  }
  const parametrosDistritos: ParametrosTerritorios = {
    nivel: 'distrito',
    orden: 'tasa',
    min_personas: MIN_PERSONAS_DISTRITO,
    limite: cantidad,
    departamento: filtro,
  }
  const provincias = useTerritorios(parametrosProvincias)
  const distritos = useTerritorios(parametrosDistritos)
  const departamentos = useTerritorios({ nivel: 'departamento', orden: 'tasa', limite: 25 })
  const resumen = useResumenImpacto()

  const opcionesDepartamento = [
    { valor: TODOS, etiqueta: 'Todo el país' },
    ...[...(departamentos.data?.items ?? [])]
      .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'))
      .map((item) => ({ valor: item.departamento, etiqueta: item.etiqueta })),
  ]
  const ambito = filtro ? etiquetas(filtro).departamento : 'nacional'

  const datosExportacion = {
    provincias: provincias.data,
    distritos: distritos.data,
    departamentos: departamentos.data,
  }
  const hayFilas = filasExportables(datosExportacion) > 0
  const recargando = provincias.isPlaceholderData || distritos.isPlaceholderData

  return (
    <Pagina titulo="Prioridades para brigadas móviles" subtitulo="Respuesta a la pregunta de impacto: dónde y a quién buscar primero">
      <div className="mx-auto max-w-[1200px] space-y-5">
        <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-rural-soft px-6 py-6">
          <div className="min-w-[280px] flex-1">
            <h2 className="text-[18px] font-bold tracking-[-0.2px] text-ink">¿Dónde enviar brigadas móviles primero?</h2>
            <p className="mt-1.5 text-[13px] leading-[19px] text-muted">
              Ordenamos las provincias rurales por personas por recuperar = personas con 1.ª dosis × tasa de deserción
              observada. El simulador complementa este ranking con la probabilidad individual de cada persona.
            </p>
          </div>
          <Boton
            variante="secundario"
            icono={<Download className="size-4" aria-hidden="true" />}
            disabled={!hayFilas}
            onClick={() => exportarPrioridades(datosExportacion, etiquetas, filtro ? filtro.toLowerCase().replace(/\s+/g, '_') : 'nacional')}
          >
            Exportar CSV
          </Boton>
        </section>

        <div className="flex flex-wrap items-end gap-4" role="group" aria-label="Filtros de las tablas">
          <Campo
            tipo="selector"
            className="w-[240px]"
            etiqueta="Departamento"
            value={departamento}
            onChange={(evento) => setDepartamento(evento.target.value)}
            opciones={opcionesDepartamento}
            disabled={!departamentos.data}
          />
          <Campo
            tipo="selector"
            className="w-[160px]"
            etiqueta="Mostrar"
            value={String(cantidad)}
            onChange={(evento) => setCantidad(Number(evento.target.value))}
            opciones={CANTIDADES.map((valor) => ({ valor: String(valor), etiqueta: `Top ${valor}` }))}
          />
          <p className="pb-3 text-[12px] text-subtle" aria-live="polite">
            {recargando ? 'Actualizando…' : `El CSV incluye las ${filasExportables(datosExportacion)} filas que ves abajo.`}
          </p>
        </div>

        <div className="grid items-start gap-5 min-[1150px]:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
          <Tarjeta
            titulo="Provincias rurales con mayor deserción"
            subtitulo={`Top ${cantidad} ${filtro ? `de ${ambito}` : 'nacional'} por personas por recuperar`}
            className={unirClases('min-w-0 transition-opacity', provincias.isPlaceholderData && 'opacity-60')}
          >
            <BloqueConsulta
              consulta={provincias}
              esqueleto={<Esqueleto filas={6} alto="h-8" />}
              esVacio={(datos) => datos.items.length === 0}
              mensajeVacio={`No hay provincias rurales con datos en ${ambito === 'nacional' ? 'el país' : ambito}.`}
            >
              {(datos) => <TablaProvincias datos={datos} filtrado={Boolean(filtro)} />}
            </BloqueConsulta>
          </Tarjeta>

          <Tarjeta
            titulo="Distritos con mayor tasa"
            subtitulo={`Top ${cantidad} ${filtro ? `de ${ambito}` : 'nacional'} · personas con 1.ª dosis debajo (mínimo ${MIN_PERSONAS_DISTRITO})`}
            className={unirClases('min-w-0 transition-opacity', distritos.isPlaceholderData && 'opacity-60')}
          >
            <BloqueConsulta
              consulta={distritos}
              esqueleto={<Esqueleto filas={5} alto="h-8" />}
              esVacio={(datos) => datos.items.length === 0}
              mensajeVacio="No hay distritos con suficientes personas para comparar."
            >
              {(datos) => <ListaDistritos datos={datos} />}
            </BloqueConsulta>
          </Tarjeta>
        </div>

        <div className="grid items-start gap-5 min-[1150px]:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
          <Tarjeta
            className="min-w-0"
            titulo="Departamentos más rurales"
            subtitulo="% de personas en zona rural vs. tasa de deserción"
          >
            <BloqueConsulta
              consulta={departamentos}
              esqueleto={<Esqueleto filas={7} alto="h-8" />}
              esVacio={(datos) => datos.items.length === 0}
              mensajeVacio="No hay departamentos con datos."
            >
              {(datos) => <TablaDepartamentos datos={datos} resaltado={filtro} />}
            </BloqueConsulta>
          </Tarjeta>

          <Tarjeta className="min-w-0" titulo="Acciones sugeridas" subtitulo="Basadas en los hallazgos del análisis y del modelo">
            {provincias.isPending && resumen.isPending ? (
              <Esqueleto filas={3} alto="h-10" />
            ) : (
              <AccionesSugeridas provincias={provincias.data} resumen={resumen.data} />
            )}
          </Tarjeta>
        </div>
      </div>
    </Pagina>
  )
}
