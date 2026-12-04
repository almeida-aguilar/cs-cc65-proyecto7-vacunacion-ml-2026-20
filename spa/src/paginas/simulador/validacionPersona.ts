// Valores del formulario del simulador y su validación en el cliente (las
// mismas reglas que el contrato §3 valida en la API).

import type { PeticionPersona, RespuestaCatalogos, Sexo } from '../../api/tipos.ts'
import { formatearFechaCorta } from '../../utilidades/formato.ts'

export interface ValoresPersona {
  edad: string
  sexo: Sexo | ''
  departamento: string
  provincia: string
  distrito: string
  fabricante: string
  fecha_primera_dosis: string
}

export type CampoPersona = keyof ValoresPersona
export type ErroresPersona = Partial<Record<CampoPersona, string>>

export const VALORES_VACIOS: ValoresPersona = {
  edad: '',
  sexo: '',
  departamento: '',
  provincia: '',
  distrito: '',
  fabricante: '',
  fecha_primera_dosis: '',
}

/** Ejemplo de la pantalla de Figma, si existe en el catálogo. */
export const VALORES_EJEMPLO: ValoresPersona = {
  edad: '34',
  sexo: 'FEMENINO',
  departamento: 'LORETO',
  provincia: 'DATEM DEL MARANON',
  distrito: 'CAHUAPANAS',
  fabricante: 'SINOPHARM',
  fecha_primera_dosis: '2021-09-14',
}

export const EDAD_MAXIMA = 110

/** Orden en que se revisan los campos (para enfocar el primero con error). */
export const ORDEN_CAMPOS: CampoPersona[] = [
  'edad',
  'sexo',
  'departamento',
  'provincia',
  'distrito',
  'fabricante',
  'fecha_primera_dosis',
]

export function ubicacionEnCatalogo(valores: ValoresPersona, catalogo: RespuestaCatalogos) {
  const departamento = catalogo.departamentos.find((d) => d.nombre === valores.departamento)
  const provincia = departamento?.provincias.find((p) => p.nombre === valores.provincia)
  const distrito = provincia?.distritos.find((x) => x.nombre === valores.distrito)
  return { departamento, provincia, distrito }
}

/** Ejemplo de Figma solo si el catálogo lo tiene; si no, el formulario vacío. */
export function valoresIniciales(catalogo: RespuestaCatalogos): ValoresPersona {
  const { distrito } = ubicacionEnCatalogo(VALORES_EJEMPLO, catalogo)
  return distrito ? VALORES_EJEMPLO : VALORES_VACIOS
}

export function validarPersona(valores: ValoresPersona, catalogo: RespuestaCatalogos): ErroresPersona {
  const errores: ErroresPersona = {}
  const edadTexto = valores.edad.trim()
  const edad = Number(edadTexto)
  if (edadTexto === '') errores.edad = 'Escribe la edad en años.'
  else if (!Number.isInteger(edad)) errores.edad = 'La edad debe ser un número entero de años.'
  else if (edad < 0 || edad > EDAD_MAXIMA) errores.edad = `La edad debe estar entre 0 y ${EDAD_MAXIMA} años.`

  if (!valores.sexo) errores.sexo = 'Elige el sexo.'

  const { departamento, provincia, distrito } = ubicacionEnCatalogo(valores, catalogo)
  if (!departamento) errores.departamento = 'Elige el departamento.'
  else if (!provincia) errores.provincia = 'Elige la provincia.'
  else if (!distrito) errores.distrito = 'Elige el distrito.'

  if (!valores.fabricante || !catalogo.fabricantes.includes(valores.fabricante)) {
    errores.fabricante = 'Elige el fabricante de la 1.ª dosis.'
  }

  const fecha = valores.fecha_primera_dosis
  const inicio = catalogo.fecha_inicio_campana
  const corte = catalogo.fecha_corte
  if (!fecha) errores.fecha_primera_dosis = 'Indica la fecha de la 1.ª dosis.'
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) errores.fecha_primera_dosis = 'La fecha no es válida.'
  else if (fecha < inicio || fecha > corte) {
    errores.fecha_primera_dosis = `Debe estar entre el ${formatearFechaCorta(inicio)} (inicio de la campaña) y el ${formatearFechaCorta(corte)}.`
  }
  return errores
}

/** Convierte valores ya validados en el cuerpo de POST /predict/persona. */
export function aPeticion(valores: ValoresPersona): PeticionPersona {
  return {
    edad: Number(valores.edad),
    sexo: valores.sexo as Sexo,
    departamento: valores.departamento,
    provincia: valores.provincia,
    distrito: valores.distrito,
    fabricante: valores.fabricante,
    fecha_primera_dosis: valores.fecha_primera_dosis,
  }
}

export function aValores(peticion: PeticionPersona): ValoresPersona {
  return { ...peticion, edad: String(peticion.edad) }
}
