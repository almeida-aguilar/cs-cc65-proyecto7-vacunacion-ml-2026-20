import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useResumenImpacto } from '../api/consultas.ts'
import { MensajeError } from '../componentes/EstadoConsulta.tsx'
import { Kpi } from '../componentes/Kpi.tsx'
import { Pagina } from '../componentes/Pagina.tsx'
import {
  formatearEntero,
  formatearNumero,
  formatearPorcentaje,
  formatearRazon,
} from '../utilidades/formato.ts'
import { DesercionDepartamentos } from './panel/DesercionDepartamentos.tsx'
import { FabricantePrimeraDosis } from './panel/FabricantePrimeraDosis.tsx'
import { PrediccionesEnVivo } from './panel/PrediccionesEnVivo.tsx'
import { RuralUrbanoEdad } from './panel/RuralUrbanoEdad.tsx'

function BannerPregunta() {
  return (
    <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-primary px-6 py-6 text-white">
      <div className="min-w-[280px] flex-1">
        <p className="text-[11px] font-bold tracking-[0.9px] text-white/80 uppercase">Pregunta de impacto social</p>
        <h2 className="mt-2 text-[18px] leading-[26px] font-bold tracking-[-0.2px]">
          ¿Qué grupos y zonas tienen mayor probabilidad de no volver por su segunda dosis, para priorizar brigadas
          móviles y campañas de seguimiento?
        </h2>
      </div>
      <Link
        to="/prioridades"
        className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] bg-surface px-4 text-[14px] font-semibold text-primary transition-colors hover:bg-primary-soft focus-visible:outline-white"
      >
        Ver prioridades rurales
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  )
}

const CLASE_KPI = 'min-w-0'

function KpisImpacto() {
  const consulta = useResumenImpacto()
  const { data } = consulta

  if (!data) {
    if (consulta.isError) {
      return <MensajeError causa={consulta.error} alReintentar={() => void consulta.refetch()} />
    }
    return (
      <div className="grid grid-cols-2 gap-4 min-[1150px]:grid-cols-4" role="status" aria-live="polite">
        <span className="sr-only">Cargando indicadores…</span>
        {Array.from({ length: 4 }, (_, indice) => (
          <div key={indice} className="h-[106px] animate-pulse rounded-2xl border border-border bg-surface" aria-hidden="true" />
        ))}
      </div>
    )
  }

  const { personas, desertores, tasa, rural, urbana, riesgo_relativo, modelo_referencia } = data
  return (
    <div className="grid grid-cols-2 gap-4 min-[1150px]:grid-cols-4">
      <Kpi className={CLASE_KPI} etiqueta="Personas analizadas" valor={formatearEntero(personas)} nota="Recibieron la 1.ª dosis" />
      <Kpi
        className={CLASE_KPI}
        etiqueta="No volvieron por la 2.ª"
        valor={formatearEntero(desertores)}
        nota={`${formatearPorcentaje(tasa, 2)} del total nacional`}
      />
      <Kpi
        className={CLASE_KPI}
        etiqueta="Deserción en zona rural"
        valor={formatearPorcentaje(rural.tasa, 2)}
        nota={`vs. ${formatearPorcentaje(urbana.tasa, 2)} urbana · riesgo ${formatearRazon(riesgo_relativo)}`}
      />
      <Kpi
        className={CLASE_KPI}
        etiqueta="AUC del modelo"
        valor={formatearNumero(modelo_referencia.auc, 3)}
        nota={`Sensibilidad ${formatearPorcentaje(modelo_referencia.sensibilidad)} en prueba`}
      />
    </div>
  )
}

/** Pantalla 02 · Panel de impacto social. */
export function PanelImpacto() {
  return (
    <Pagina
      titulo="Panel de impacto social"
      subtitulo="Deserción de la 2.ª dosis COVID-19 en 30,6 millones de personas del Registro Nacional de Vacunación"
    >
      <div className="mx-auto max-w-[1200px] space-y-5">
        <BannerPregunta />
        <KpisImpacto />
        <div className="grid gap-5 min-[1150px]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <DesercionDepartamentos />
          <RuralUrbanoEdad />
        </div>
        <div className="grid gap-5 min-[1150px]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <PrediccionesEnVivo />
          <FabricantePrimeraDosis />
        </div>
      </div>
    </Pagina>
  )
}
