import { Download, Upload } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { usePredecirLote } from '../../api/consultas.ts'
import type { RespuestaPrediccionLote } from '../../api/tipos.ts'
import { Boton } from '../../componentes/Boton.tsx'
import { Tarjeta } from '../../componentes/Tarjeta.tsx'
import { unirClases } from '../../componentes/clases.ts'
import { descargarCsv, fechaArchivo } from '../../utilidades/csv.ts'
import { textoError } from '../../utilidades/errores.ts'
import { formatearEntero, formatearMs } from '../../utilidades/formato.ts'
import { ErrorLecturaLote, leerArchivoLote, MAX_FILAS_LOTE } from './lecturaLote.ts'

interface LoteProcesado {
  archivo: string
  respuesta: RespuestaPrediccionLote
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="rounded-[10px] bg-bg px-3 py-2.5">
      <dt className="text-[11.5px] text-muted">{etiqueta}</dt>
      <dd className="mt-0.5 font-mono text-[15px] font-semibold text-ink">{valor}</dd>
    </div>
  )
}

function descargarResultados({ archivo, respuesta }: LoteProcesado) {
  const base = archivo.replace(/\.[^.]+$/, '')
  descargarCsv(
    `predicciones_${base}_${fechaArchivo()}.csv`,
    ['fila', 'probabilidad', 'clase', 'umbral', 'origen'],
    respuesta.predicciones.map((prediccion, indice) => [
      indice + 1,
      prediccion.probabilidad,
      prediccion.clase,
      respuesta.umbral,
      prediccion.origen,
    ]),
  )
}

/** Predicción por lote: archivo CSV o JSON con vectores del modelo → POST /predict. */
export function PrediccionLote() {
  const entrada = useRef<HTMLInputElement>(null)
  const prediccion = usePredecirLote()
  const [arrastrando, setArrastrando] = useState(false)
  const [errorLectura, setErrorLectura] = useState<string | null>(null)
  const [ultimo, setUltimo] = useState<LoteProcesado | null>(null)

  const procesar = async (archivo: File | undefined) => {
    if (!archivo) return
    setErrorLectura(null)
    prediccion.reset()
    try {
      const peticion = await leerArchivoLote(archivo)
      const respuesta = await prediccion.mutateAsync(peticion)
      setUltimo({ archivo: archivo.name, respuesta })
    } catch (causa) {
      if (causa instanceof ErrorLecturaLote) setErrorLectura(causa.message)
      // Los errores de la API quedan en prediccion.error.
    } finally {
      if (entrada.current) entrada.current.value = ''
    }
  }

  const soltar = (evento: DragEvent<HTMLDivElement>) => {
    evento.preventDefault()
    setArrastrando(false)
    void procesar(evento.dataTransfer.files[0])
  }

  const mensajeError = errorLectura ?? (prediccion.isError ? textoError(prediccion.error) : null)

  return (
    <Tarjeta
      titulo="Predicción por lote"
      subtitulo={`Hasta ${formatearEntero(MAX_FILAS_LOTE)} personas por envío, con las 50 variables del modelo ya preparadas`}
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div>
          <div
            onDragOver={(evento) => {
              evento.preventDefault()
              setArrastrando(true)
            }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={soltar}
            className={unirClases(
              'flex flex-wrap items-center gap-4 rounded-2xl border-2 border-dashed px-5 py-5 transition-colors',
              arrastrando ? 'border-primary bg-primary-soft' : 'border-acento/60 bg-primary-soft/50',
            )}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white">
              <Upload className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-ink">Arrastra un CSV o JSON con las personas a evaluar</p>
              <p className="mt-0.5 text-[12px] text-muted">
                Una fila por persona con las 50 variables numéricas en el orden del modelo (como
                data/modelo/valid_raw.csv; la columna «deserto» se ignora).
              </p>
            </div>
            <input
              ref={entrada}
              id="archivo-lote"
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="sr-only"
              onChange={(evento) => void procesar(evento.target.files?.[0])}
            />
            <Boton
              variante="secundario"
              onClick={() => entrada.current?.click()}
              disabled={prediccion.isPending}
              aria-controls="archivo-lote"
            >
              {prediccion.isPending ? 'Enviando…' : 'Elegir archivo'}
            </Boton>
          </div>
          {mensajeError && (
            <p role="alert" className="mt-3 rounded-[10px] bg-risk-soft px-3.5 py-2.5 text-[13px] font-medium text-risk">
              {mensajeError}
            </p>
          )}
        </div>

        <div aria-live="polite">
          <p className="mb-2 text-[12px] text-muted">
            {ultimo ? `Último lote: ${ultimo.archivo}` : 'Aún no se envió ningún lote en esta sesión.'}
          </p>
          {ultimo && (
            <>
              <dl className="grid grid-cols-3 gap-2">
                <Dato etiqueta="Filas" valor={formatearEntero(ultimo.respuesta.total)} />
                <Dato etiqueta="Probables" valor={formatearEntero(ultimo.respuesta.positivas)} />
                <Dato etiqueta="Latencia" valor={formatearMs(ultimo.respuesta.latencia_ms)} />
              </dl>
              <Boton
                variante="fantasma"
                className="mt-2"
                icono={<Download className="size-4" aria-hidden="true" />}
                onClick={() => descargarResultados(ultimo)}
              >
                Descargar resultados
              </Boton>
            </>
          )}
        </div>
      </div>
    </Tarjeta>
  )
}
