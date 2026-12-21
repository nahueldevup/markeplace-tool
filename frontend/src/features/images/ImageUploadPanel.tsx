import { Button, Input, Label, ProgressBar } from '@heroui/react'
import { type ChangeEvent, useRef, useState } from 'react'
import { FieldLabel } from '../../components/FormControls'
import { getErrorMessage } from '../../lib/api/errors'
import type { ImageAssetDetailRead } from '../../lib/api/types'
import { formatBytes } from '../../lib/format'
import { uploadImage } from './api'
import { warningCategoryLabel } from './labels'

type UploadStatus = 'queued' | 'uploading' | 'done' | 'error'

type UploadItem = {
  id: string
  file: File
  filename: string
  sizeBytes: number
  progress: number
  status: UploadStatus
  error?: string
  result?: ImageAssetDetailRead
}

function statusLabel(status: UploadStatus): string {
  if (status === 'done') {
    return 'Procesada'
  }
  if (status === 'error') {
    return 'Error'
  }
  if (status === 'queued') {
    return 'En cola'
  }
  return 'Subiendo…'
}

export function ImageUploadPanel({ onUploaded }: { onUploaded: () => void | Promise<void> }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const nextIdRef = useRef(0)
  const uploadChainRef = useRef<Promise<void>>(Promise.resolve())
  const [items, setItems] = useState<UploadItem[]>([])
  const [reason, setReason] = useState('')
  const [isDragging, setIsDragging] = useState(false)

  const patchItem = (id: string, patch: Partial<UploadItem>) => {
    setItems((previous) => previous.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  const runUpload = async (item: UploadItem, uploadReason: string | undefined) => {
    patchItem(item.id, { status: 'uploading' })
    try {
      const result = await uploadImage(item.file, {
        reason: uploadReason,
        onProgress: (percent) => patchItem(item.id, { progress: percent }),
      })
      patchItem(item.id, { status: 'done', progress: 100, result })
      await onUploaded()
    } catch (error) {
      patchItem(item.id, {
        status: 'error',
        error: getErrorMessage(error, `No se pudo subir "${item.filename}"`),
      })
    }
  }

  const startUploads = (files: File[]) => {
    if (files.length === 0) {
      return
    }
    const uploadReason = reason.trim() || undefined
    const batch: UploadItem[] = files.map((file) => ({
      id: `upload-${nextIdRef.current++}`,
      file,
      filename: file.name,
      sizeBytes: file.size,
      progress: 0,
      status: 'queued',
    }))
    setItems((previous) => [...batch, ...previous])
    // Procesa en serie para que la detección de duplicados vea cada imagen ya confirmada.
    for (const item of batch) {
      uploadChainRef.current = uploadChainRef.current.then(() => runUpload(item, uploadReason))
    }
  }

  const hasActiveUploads = items.some(
    (item) => item.status === 'queued' || item.status === 'uploading',
  )

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    startUploads(files)
    event.target.value = ''
  }

  return (
    <section className="flex flex-col gap-4" aria-labelledby="upload-title">
      <fieldset
        aria-label="Zona de carga de imágenes"
        className={`flex flex-col gap-4 rounded-2xl border-2 border-dashed p-5 transition-colors ${
          isDragging ? 'border-accent bg-accent-soft/40' : 'border-border bg-surface-secondary/40'
        }`}
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setIsDragging(false)
          startUploads(Array.from(event.dataTransfer.files))
        }}
      >
        <div className="flex flex-col gap-1">
          <h3 id="upload-title" className="text-lg font-semibold">
            Cargar imágenes
          </h3>
          <p className="text-sm text-muted">
            Arrastrá una o varias imágenes acá o seleccionalas. Cada archivo se procesa por separado
            y podés seguir el progreso de carga.
          </p>
          <p className="text-xs text-muted">
            El original se conserva intacto; la copia procesada y la miniatura se generan sin
            metadatos privados con reporte ExifTool verificable. La detección de duplicados y
            similitud visual se calcula de forma independiente de la limpieza de metadatos.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex w-full max-w-sm flex-col gap-1.5">
            <FieldLabel htmlFor="image-upload-reason">Motivo de carga (opcional)</FieldLabel>
            <Input
              id="image-upload-reason"
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Ej.: fotos del lote de verano"
            />
          </div>
          <Button onPress={() => inputRef.current?.click()}>Seleccionar imágenes</Button>
          <input
            ref={inputRef}
            id="image-upload-input"
            type="file"
            accept="image/*"
            multiple
            aria-label="Archivos de imagen"
            className="sr-only"
            onChange={handleInputChange}
          />
        </div>
      </fieldset>

      {items.length > 0 ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-semibold">Cargas de esta sesión</h4>
            <Button
              size="sm"
              variant="secondary"
              isDisabled={hasActiveUploads}
              onPress={() => setItems([])}
            >
              Limpiar lista
            </Button>
          </div>
          <ul className="flex flex-col gap-2" aria-label="Cargas de imágenes">
            {items.map((item) => (
              <li key={item.id} className="rounded-2xl border border-border bg-surface p-4">
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="break-words text-sm font-medium">{item.filename}</span>
                      <span className="text-xs text-muted">
                        {formatBytes(item.sizeBytes)}
                        {item.result
                          ? ` · ${item.result.original_format} → ${item.result.processed_format} · ${item.result.width}×${item.result.height}`
                          : ''}
                      </span>
                    </div>
                    <span
                      className={
                        item.status === 'done'
                          ? 'rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success-soft-foreground'
                          : item.status === 'error'
                            ? 'rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-medium text-danger-soft-foreground'
                            : item.status === 'queued'
                              ? 'rounded-full border border-border bg-surface-secondary px-2.5 py-0.5 text-xs font-medium text-muted'
                              : 'rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-soft-foreground'
                      }
                    >
                      {statusLabel(item.status)}
                    </span>
                  </div>

                  {item.status !== 'error' ? (
                    <ProgressBar
                      aria-label={`Progreso de ${item.filename}`}
                      size="sm"
                      color={item.status === 'done' ? 'success' : 'accent'}
                      value={item.progress}
                    >
                      <Label className="text-xs text-muted">
                        {item.status === 'done'
                          ? item.result?.metadata_verified_clean
                            ? 'Original conservado y copia limpia verificada'
                            : 'Procesada con observaciones'
                          : item.status === 'queued'
                            ? 'En cola para subir…'
                            : 'Subiendo y procesando…'}
                      </Label>
                      <ProgressBar.Output className="text-xs text-muted" />
                      <ProgressBar.Track>
                        <ProgressBar.Fill />
                      </ProgressBar.Track>
                    </ProgressBar>
                  ) : null}

                  {item.status === 'error' ? (
                    <p className="text-sm text-danger" role="alert">
                      {item.error}
                    </p>
                  ) : null}

                  {item.status === 'done' && item.result ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.result.warnings.length === 0 ? (
                        <span className="text-xs text-muted">
                          Sin advertencias de calidad ni duplicados.
                        </span>
                      ) : (
                        item.result.warnings.map((warning, index) => (
                          <span
                            key={`${warning.code}-${warning.related_image_id ?? index}`}
                            className="inline-flex items-center rounded-full border border-border bg-warning-soft px-2.5 py-0.5 text-xs text-warning-soft-foreground"
                          >
                            {warningCategoryLabel(warning.category)}: {warning.message}
                          </span>
                        ))
                      )}
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
