import { Alert, Button } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { AppModal } from '../../components/AppModal'
import { EntityStatusChip, LoadingCard, QueryErrorAlert } from '../../components/QueryFeedback'
import type { ImageAssetDetailRead } from '../../lib/api/types'
import { formatBytes, formatDateTime } from '../../lib/format'
import { getImage, imageFileUrl } from './api'
import {
  brightnessLevelLabel,
  metadataSummary,
  orientationLabel,
  resolutionLevelLabel,
  sharpnessLevelLabel,
  warningCategoryLabel,
  warningLabel,
} from './labels'

function KeyList({ keys, emptyLabel }: { keys: string[]; emptyLabel: string }) {
  if (keys.length === 0) {
    return <p className="text-xs text-muted">{emptyLabel}</p>
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {keys.map((key) => (
        <span
          key={key}
          className="inline-flex items-center rounded-full border border-border bg-surface-secondary px-2 py-0.5 font-mono text-[11px] text-muted"
        >
          {key}
        </span>
      ))}
    </div>
  )
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-secondary/40 p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function DataRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="break-words text-sm">{children}</dd>
    </div>
  )
}

function ImageDetailContent({ image }: { image: ImageAssetDetailRead }) {
  const report = image.metadata_report
  const quality = image.quality_report
  const remainingKeys = Object.keys(report.processed_metadata)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <EntityStatusChip
          isActive={image.is_active}
          activeLabel="Activa"
          inactiveLabel="Archivada"
        />
        <span
          className={
            image.metadata_verified_clean
              ? 'rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success-soft-foreground'
              : 'rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-medium text-danger-soft-foreground'
          }
        >
          {metadataSummary(report)}
        </span>
        <span className="rounded-full border border-border bg-surface-secondary px-2.5 py-0.5 text-xs text-muted">
          {orientationLabel(image)}
        </span>
        {image.exif_orientation !== null ? (
          <span className="rounded-full border border-border bg-surface-secondary px-2.5 py-0.5 text-xs text-muted">
            Orientación EXIF original: {image.exif_orientation}
          </span>
        ) : null}
      </div>

      {image.warnings.length > 0 ? (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Advertencias detectadas ({image.warnings.length})</Alert.Title>
            <Alert.Description>
              <span className="mt-1 flex flex-col gap-1">
                {image.warnings.map((warning, index) => (
                  <span
                    key={`${warning.code}-${warning.related_image_id ?? index}`}
                    className="block"
                  >
                    {warningCategoryLabel(warning.category)} · {warningLabel(warning.code)}:{' '}
                    {warning.message}
                  </span>
                ))}
              </span>
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : (
        <p className="text-sm text-muted">
          Sin advertencias de calidad, duplicados ni similitud visual.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <figure className="flex flex-col gap-2 rounded-2xl border border-border p-3">
          <a
            href={imageFileUrl(image.id, 'original')}
            target="_blank"
            rel="noreferrer"
            className="flex h-52 items-center justify-center overflow-hidden rounded-xl bg-surface-secondary"
          >
            <img
              src={imageFileUrl(image.id, 'original')}
              alt={`Original de ${image.original_filename}`}
              className="max-h-52 max-w-full object-contain"
            />
          </a>
          <figcaption className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Original intacto</span>
            <span className="text-xs text-muted">
              {image.original_format} · {formatBytes(image.original_size_bytes)}
            </span>
            <a
              href={imageFileUrl(image.id, 'original')}
              target="_blank"
              rel="noreferrer"
              className="w-fit text-xs font-medium text-accent hover:underline"
            >
              Abrir original
            </a>
          </figcaption>
        </figure>
        <figure className="flex flex-col gap-2 rounded-2xl border border-border p-3">
          <a
            href={imageFileUrl(image.id, 'processed')}
            target="_blank"
            rel="noreferrer"
            className="flex h-52 items-center justify-center overflow-hidden rounded-xl bg-surface-secondary"
          >
            <img
              src={imageFileUrl(image.id, 'processed')}
              alt={`Copia procesada de ${image.original_filename}`}
              className="max-h-52 max-w-full object-contain"
            />
          </a>
          <figcaption className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Copia procesada sin metadatos privados</span>
            <span className="text-xs text-muted">
              {image.processed_format} · {formatBytes(image.processed_size_bytes)} · {image.width}×
              {image.height}
            </span>
            <span className="flex flex-wrap gap-3">
              <a
                href={imageFileUrl(image.id, 'processed')}
                target="_blank"
                rel="noreferrer"
                className="w-fit text-xs font-medium text-accent hover:underline"
              >
                Abrir copia procesada
              </a>
              <a
                href={imageFileUrl(image.id, 'thumbnail')}
                target="_blank"
                rel="noreferrer"
                className="w-fit text-xs font-medium text-accent hover:underline"
              >
                Abrir miniatura ({formatBytes(image.thumbnail_size_bytes)})
              </a>
            </span>
          </figcaption>
        </figure>
      </div>

      <DetailSection title="Datos registrados">
        <dl className="grid gap-4 sm:grid-cols-2">
          <DataRow label="Formato">
            {image.original_format} ({image.mime_type_original}) → {image.processed_format} (
            {image.mime_type_processed})
          </DataRow>
          <DataRow label="Dimensiones de la copia">
            {image.width}×{image.height} px
          </DataRow>
          <DataRow label="Tamaños">
            Original {formatBytes(image.original_size_bytes)} · Procesada{' '}
            {formatBytes(image.processed_size_bytes)} · Miniatura{' '}
            {formatBytes(image.thumbnail_size_bytes)}
          </DataRow>
          <DataRow label="Hash SHA-256 del original">
            <span className="break-all font-mono text-xs">{image.original_sha256}</span>
          </DataRow>
          <DataRow label="Hash SHA-256 de la copia">
            <span className="break-all font-mono text-xs">{image.processed_sha256}</span>
          </DataRow>
          <DataRow label="Hash perceptual">
            <span className="font-mono text-xs">{image.perceptual_hash}</span>
          </DataRow>
          <DataRow label="Alta y actualización">
            {formatDateTime(image.created_at)} · {formatDateTime(image.updated_at)}
          </DataRow>
          <DataRow label="Pipeline">Versión {image.pipeline_version}</DataRow>
        </dl>
      </DetailSection>

      <DetailSection title="Calidad verificada">
        <dl className="grid gap-4 sm:grid-cols-3">
          <DataRow label="Resolución">
            {resolutionLevelLabel(quality.resolution_level)} · lado menor {quality.min_side} px ·{' '}
            {quality.megapixels} MP
          </DataRow>
          <DataRow label="Nitidez">
            {sharpnessLevelLabel(quality.sharpness_level)} · índice {quality.sharpness}
          </DataRow>
          <DataRow label="Luminosidad">
            {brightnessLevelLabel(quality.brightness_level)} · promedio {quality.brightness} de 255
          </DataRow>
        </dl>
      </DetailSection>

      <DetailSection title="Reporte de metadatos (ExifTool)">
        <dl className="grid gap-4 sm:grid-cols-2">
          <DataRow label="Versión de ExifTool">{report.exiftool_version}</DataRow>
          <DataRow label="Herramienta de limpieza">{report.cleanup_tool}</DataRow>
          <DataRow label="Limpieza aplicada">{report.cleanup_applied ? 'Sí' : 'No'}</DataRow>
          <DataRow label="Limpieza verificada">
            {report.verified_clean ? 'Sí, sin metadatos privados residuales' : 'No'}
          </DataRow>
          <DataRow label="Original inmutable">
            {report.original_immutable ? 'Sí, mismo SHA-256 que al recibir' : 'No'}
          </DataRow>
        </dl>
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            Campos eliminados de la copia ({report.removed_fields.length})
          </p>
          <KeyList
            keys={report.removed_fields}
            emptyLabel="El original no traía metadatos privados que eliminar."
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            Campos sensibles detectados en el original ({report.sensitive_fields_found.length})
          </p>
          <KeyList
            keys={report.sensitive_fields_found}
            emptyLabel="No se detectaron campos sensibles en el original."
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            Metadatos restantes en la copia procesada ({remainingKeys.length})
          </p>
          <KeyList
            keys={remainingKeys}
            emptyLabel="Sin metadatos restantes en la copia procesada."
          />
        </div>
        <p className="text-xs text-muted">
          La detección de duplicados y similitud visual se calcula sobre el original y es
          independiente de esta limpieza; limpiar metadatos no evita las advertencias.
        </p>
        <details className="rounded-xl border border-border p-3">
          <summary className="cursor-pointer text-xs font-medium text-accent">
            Ver reporte ExifTool completo (JSON original y copia procesada)
          </summary>
          <div className="mt-3 grid gap-3">
            <div>
              <p className="mb-1 text-xs font-medium text-muted">Original</p>
              <pre className="max-h-48 overflow-auto rounded-lg bg-surface-secondary p-3 font-mono text-[11px]">
                {JSON.stringify(report.original_metadata, null, 2)}
              </pre>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-muted">Copia procesada</p>
              <pre className="max-h-48 overflow-auto rounded-lg bg-surface-secondary p-3 font-mono text-[11px]">
                {JSON.stringify(report.processed_metadata, null, 2)}
              </pre>
            </div>
          </div>
        </details>
      </DetailSection>
    </div>
  )
}

export function ImageDetailModal({ imageId, onClose }: { imageId: number; onClose: () => void }) {
  const detailQuery = useQuery({
    queryKey: ['image', imageId],
    queryFn: () => getImage(imageId),
  })
  const image = detailQuery.data

  return (
    <AppModal
      isOpen
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
      title={image ? `${image.original_filename}` : 'Detalle de imagen'}
      description={
        image ? `Imagen #${image.id} · Alta ${formatDateTime(image.created_at)}` : undefined
      }
      size="lg"
      footer={
        <Button variant="secondary" onPress={onClose}>
          Cerrar
        </Button>
      }
    >
      {detailQuery.isPending ? <LoadingCard label="Cargando detalle y reporte…" /> : null}
      {detailQuery.isError ? (
        <QueryErrorAlert title="No se pudo cargar la imagen" error={detailQuery.error} />
      ) : null}
      {image ? <ImageDetailContent image={image} /> : null}
    </AppModal>
  )
}
