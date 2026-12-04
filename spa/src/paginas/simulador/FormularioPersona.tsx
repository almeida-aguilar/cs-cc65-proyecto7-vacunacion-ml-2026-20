import { useRef, useState, type FormEvent } from 'react'
import type { PeticionPersona, RespuestaCatalogos } from '../../api/tipos.ts'
import { Boton } from '../../componentes/Boton.tsx'
import { Campo } from '../../componentes/Campo.tsx'
import { unirClases } from '../../componentes/clases.ts'
import { formatearPorcentaje } from '../../utilidades/formato.ts'
import { textoFabricante, textoSexo } from '../../utilidades/textos.ts'
import {
  aPeticion,
  EDAD_MAXIMA,
  ORDEN_CAMPOS,
  ubicacionEnCatalogo,
  validarPersona,
  VALORES_VACIOS,
  type CampoPersona,
  type ErroresPersona,
  type ValoresPersona,
} from './validacionPersona.ts'

interface PropiedadesFormularioPersona {
  catalogo: RespuestaCatalogos
  valoresIniciales: ValoresPersona
  enviando: boolean
  /** Mensaje de error de la API (400, 503…), si lo hubo. */
  errorApi: string | null
  alEnviar: (peticion: PeticionPersona) => void
  alLimpiar: () => void
}

const opcion = (valor: string, etiqueta: string) => ({ valor, etiqueta })

function ZonaResidencia({ rural, pctRural }: { rural: boolean | null; pctRural: number | null }) {
  return (
    <div className="mt-5">
      <p id="zona-residencia" className="mb-1.5 text-[13px] font-medium text-muted">
        Zona de residencia
      </p>
      <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-bg p-1" role="group" aria-labelledby="zona-residencia">
        {[false, true].map((esRural) => {
          const activa = rural === esRural
          return (
            <span
              key={String(esRural)}
              aria-current={activa || undefined}
              className={unirClases(
                'flex h-9 items-center justify-center rounded-lg text-[14px]',
                activa ? 'bg-surface font-medium text-ink shadow-[0_1px_3px_rgba(16,32,29,0.12)]' : 'text-subtle',
              )}
            >
              {esRural ? 'Rural' : 'Urbana'}
              {activa && <span className="sr-only"> (seleccionada)</span>}
            </span>
          )
        })}
      </div>
      <p className="mt-1.5 text-[12px] text-subtle">
        {rural === null || pctRural === null
          ? 'Se deduce de la provincia elegida.'
          : `Se deduce de la provincia: ${formatearPorcentaje(pctRural, 0)} de su población vive en zona rural.`}
      </p>
    </div>
  )
}

/** Formulario «Datos de la persona» con selectores en cascada y validación. */
export function FormularioPersona({
  catalogo,
  valoresIniciales,
  enviando,
  errorApi,
  alEnviar,
  alLimpiar,
}: PropiedadesFormularioPersona) {
  const [valores, setValores] = useState<ValoresPersona>(valoresIniciales)
  const [errores, setErrores] = useState<ErroresPersona>({})
  const [intentado, setIntentado] = useState(false)
  const formulario = useRef<HTMLFormElement>(null)

  const { departamento, provincia } = ubicacionEnCatalogo(valores, catalogo)

  const cambiar = (cambios: Partial<ValoresPersona>) => {
    const nuevos = { ...valores, ...cambios }
    setValores(nuevos)
    // Tras el primer intento, los mensajes se actualizan mientras se corrige.
    if (intentado) setErrores(validarPersona(nuevos, catalogo))
  }

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    setIntentado(true)
    const encontrados = validarPersona(valores, catalogo)
    setErrores(encontrados)
    const primero = ORDEN_CAMPOS.find((campo) => encontrados[campo])
    if (primero) {
      formulario.current?.querySelector<HTMLElement>(`[name="${primero}"]`)?.focus()
      return
    }
    alEnviar(aPeticion(valores))
  }

  const limpiar = () => {
    setValores(VALORES_VACIOS)
    setErrores({})
    setIntentado(false)
    alLimpiar()
  }

  const propiedadesError = (campo: CampoPersona) => ({
    name: campo,
    error: Boolean(errores[campo]),
    ayuda: errores[campo],
  })

  const cantidadErrores = Object.keys(errores).length

  return (
    <form ref={formulario} onSubmit={enviar} noValidate aria-describedby="nota-formulario">
      <div className="grid grid-cols-2 gap-x-3 gap-y-5">
        <Campo
          etiqueta="Edad (años)"
          type="number"
          inputMode="numeric"
          min={0}
          max={EDAD_MAXIMA}
          step={1}
          placeholder="Ej. 34"
          value={valores.edad}
          onChange={(evento) => cambiar({ edad: evento.target.value })}
          {...propiedadesError('edad')}
        />
        <Campo
          tipo="selector"
          etiqueta="Sexo"
          value={valores.sexo}
          onChange={(evento) => cambiar({ sexo: evento.target.value as ValoresPersona['sexo'] })}
          opciones={[opcion('', 'Elige…'), ...catalogo.sexos.map((sexo) => opcion(sexo, textoSexo(sexo)))]}
          {...propiedadesError('sexo')}
        />
        <Campo
          tipo="selector"
          className="col-span-2"
          etiqueta="Departamento"
          value={valores.departamento}
          onChange={(evento) => cambiar({ departamento: evento.target.value, provincia: '', distrito: '' })}
          opciones={[
            opcion('', 'Elige un departamento…'),
            ...catalogo.departamentos.map((d) => opcion(d.nombre, d.etiqueta)),
          ]}
          {...propiedadesError('departamento')}
        />
        <Campo
          tipo="selector"
          etiqueta="Provincia"
          value={valores.provincia}
          disabled={!departamento}
          onChange={(evento) => cambiar({ provincia: evento.target.value, distrito: '' })}
          opciones={[
            opcion('', departamento ? 'Elige…' : 'Primero el departamento'),
            ...(departamento?.provincias ?? []).map((p) => opcion(p.nombre, p.etiqueta)),
          ]}
          {...propiedadesError('provincia')}
        />
        <Campo
          tipo="selector"
          etiqueta="Distrito"
          value={valores.distrito}
          disabled={!provincia}
          onChange={(evento) => cambiar({ distrito: evento.target.value })}
          opciones={[
            opcion('', provincia ? 'Elige…' : 'Primero la provincia'),
            ...(provincia?.distritos ?? []).map((x) => opcion(x.nombre, x.etiqueta)),
          ]}
          {...propiedadesError('distrito')}
        />
      </div>

      <ZonaResidencia rural={provincia?.zona_rural ?? null} pctRural={provincia?.pct_rural ?? null} />

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Campo
          tipo="selector"
          etiqueta="Fabricante 1.ª dosis"
          value={valores.fabricante}
          onChange={(evento) => cambiar({ fabricante: evento.target.value })}
          opciones={[
            opcion('', 'Elige…'),
            ...catalogo.fabricantes.map((fabricante) =>
              opcion(fabricante, fabricante === 'DESCONOCIDO' ? 'No registrado' : textoFabricante(fabricante)),
            ),
          ]}
          {...propiedadesError('fabricante')}
        />
        <Campo
          etiqueta="Fecha 1.ª dosis"
          type="date"
          min={catalogo.fecha_inicio_campana}
          max={catalogo.fecha_corte}
          value={valores.fecha_primera_dosis}
          onChange={(evento) => cambiar({ fecha_primera_dosis: evento.target.value })}
          {...propiedadesError('fecha_primera_dosis')}
        />
      </div>

      {cantidadErrores > 0 && (
        <p role="alert" className="mt-5 rounded-[10px] bg-risk-soft px-3.5 py-2.5 text-[13px] font-medium text-risk">
          {cantidadErrores === 1 ? 'Revisa el campo marcado.' : `Revisa los ${cantidadErrores} campos marcados.`}
        </p>
      )}
      {errorApi && cantidadErrores === 0 && (
        <p role="alert" className="mt-5 rounded-[10px] bg-risk-soft px-3.5 py-2.5 text-[13px] font-medium text-risk">
          {errorApi}
        </p>
      )}

      <div className="mt-6 flex gap-3">
        <Boton type="submit" className="h-11 flex-1 text-[15px]" disabled={enviando}>
          {enviando ? 'Calculando…' : 'Calcular riesgo'}
        </Boton>
        <Boton variante="secundario" className="h-11" onClick={limpiar} disabled={enviando}>
          Limpiar
        </Boton>
      </div>
      <p id="nota-formulario" className="sr-only">
        Todos los campos son obligatorios. La zona de residencia se completa sola según la provincia.
      </p>
    </form>
  )
}
