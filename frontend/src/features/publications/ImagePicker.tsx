import { Checkbox } from '@heroui/react'
import type { ImageAssetRead } from '../../lib/api/types'
import { formatBytes } from '../../lib/format'
import { imageFileUrl } from '../images/api'

export function ImagePicker({
  images,
  selectedIds,
  onChange,
  isDisabled,
}: {
  images: ImageAssetRead[]
  selectedIds: number[]
  onChange: (selectedIds: number[]) => void
  isDisabled?: boolean
}) {
  if (images.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted">
        No hay imágenes activas en la biblioteca. Cargalas desde la sección Imágenes.
      </p>
    )
  }

  const toggle = (imageId: number, selected: boolean) => {
    const next = selected
      ? [...selectedIds.filter((id) => id !== imageId), imageId]
      : selectedIds.filter((id) => id !== imageId)
    onChange(next.sort((left, right) => left - right))
  }

  return (
    <fieldset
      className="grid gap-3 border-0 p-0 sm:grid-cols-2 lg:grid-cols-3"
      aria-label="Imágenes de la biblioteca"
    >
      {images.map((image) => {
        const isSelected = selectedIds.includes(image.id)
        return (
          <div
            key={image.id}
            className={`flex flex-col gap-2 rounded-2xl border p-3 transition-colors ${
              isSelected ? 'border-accent bg-accent-soft/30' : 'border-border bg-surface'
            }`}
          >
            <img
              src={imageFileUrl(image.id, 'thumbnail')}
              alt={`Miniatura de ${image.original_filename}`}
              className="h-28 w-full rounded-xl object-cover"
              loading="lazy"
            />
            <Checkbox
              id={`publication-image-${image.id}`}
              isSelected={isSelected}
              isDisabled={isDisabled}
              onChange={(selected) => toggle(image.id, selected)}
            >
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <span className="break-all text-xs font-medium">
                  #{image.id} · {image.original_filename}
                </span>
              </Checkbox.Content>
            </Checkbox>
            <span className="text-xs text-muted">
              {image.width}×{image.height} · {formatBytes(image.original_size_bytes)}
              {image.has_warnings ? ' · con advertencias' : ''}
            </span>
          </div>
        )
      })}
    </fieldset>
  )
}
