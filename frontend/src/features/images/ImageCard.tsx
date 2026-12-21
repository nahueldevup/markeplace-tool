import { Button, Card } from '@heroui/react'
import { EntityStatusChip } from '../../components/QueryFeedback'
import type { ImageAssetRead } from '../../lib/api/types'
import { formatBytes, formatDateTime } from '../../lib/format'
import { imageFileUrl } from './api'
import { warningCategoryLabel, warningLabel } from './labels'

export function ImageCard({
  image,
  onOpenDetail,
  onRequestStateChange,
}: {
  image: ImageAssetRead
  onOpenDetail: (imageId: number) => void
  onRequestStateChange: (image: ImageAssetRead) => void
}) {
  return (
    <Card>
      <Card.Content>
        <div className="flex flex-col gap-4">
          <div className="flex gap-4">
            <img
              src={imageFileUrl(image.id, 'thumbnail')}
              alt={`Miniatura de ${image.original_filename}`}
              className="h-24 w-24 shrink-0 rounded-xl border border-border bg-surface-secondary object-cover"
              loading="lazy"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="break-words font-medium">{image.original_filename}</span>
                <EntityStatusChip
                  isActive={image.is_active}
                  activeLabel="Activa"
                  inactiveLabel="Archivada"
                />
              </div>
              <p className="text-xs text-muted">
                {image.original_format} → {image.processed_format} · {image.width}×{image.height} px
                · {formatBytes(image.original_size_bytes)} →{' '}
                {formatBytes(image.processed_size_bytes)}
              </p>
              <p className="text-xs text-muted">Alta {formatDateTime(image.created_at)}</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={
                    image.metadata_verified_clean
                      ? 'inline-flex items-center rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success-soft-foreground'
                      : 'inline-flex items-center rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-medium text-danger-soft-foreground'
                  }
                >
                  {image.metadata_verified_clean
                    ? image.exiftool_version
                      ? `Metadatos limpios · ExifTool ${image.exiftool_version}`
                      : 'Metadatos limpios'
                    : 'Limpieza no verificada'}
                </span>
                {image.orientation_corrected ? (
                  <span className="inline-flex items-center rounded-full border border-border bg-surface-secondary px-2.5 py-0.5 text-xs text-muted">
                    Orientación corregida (EXIF {image.exif_orientation})
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {image.warnings.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              {image.warnings.map((warning, index) => (
                <div
                  key={`${warning.code}-${warning.related_image_id ?? index}`}
                  className="rounded-xl border border-border bg-warning-soft px-3 py-1.5 text-xs text-warning-soft-foreground"
                >
                  <span className="font-medium">
                    {warningCategoryLabel(warning.category)} · {warningLabel(warning.code)}
                  </span>
                  <span className="block">{warning.message}</span>
                </div>
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onPress={() => onOpenDetail(image.id)}>
              Ver detalle
            </Button>
            <Button
              size="sm"
              variant={image.is_active ? 'danger-soft' : 'secondary'}
              onPress={() => onRequestStateChange(image)}
            >
              {image.is_active ? 'Archivar' : 'Reactivar'}
            </Button>
          </div>
        </div>
      </Card.Content>
    </Card>
  )
}
