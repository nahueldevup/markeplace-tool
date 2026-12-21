import { Card, Checkbox } from '@heroui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { IconImage } from '../components/icons'
import { PageHeader } from '../components/PageHeader'
import { EmptyState, LoadingCard, QueryErrorAlert } from '../components/QueryFeedback'
import { StateChangeModal } from '../components/StateChangeModal'
import { archiveImage, listImages, reactivateImage } from '../features/images/api'
import { ImageCard } from '../features/images/ImageCard'
import { ImageDetailModal } from '../features/images/ImageDetailModal'
import { ImageUploadPanel } from '../features/images/ImageUploadPanel'
import type { ImageAssetRead } from '../lib/api/types'

export const Route = createFileRoute('/imagenes')({
  component: ImagesPage,
})

function ImagesPage() {
  const queryClient = useQueryClient()
  const [onlyWarnings, setOnlyWarnings] = useState(false)
  const [includeInactive, setIncludeInactive] = useState(false)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [stateModal, setStateModal] = useState<{ image: ImageAssetRead } | null>(null)

  const imagesQuery = useQuery({
    queryKey: ['images', { onlyWarnings, includeInactive }],
    queryFn: () => listImages({ onlyWarnings, includeInactive }),
  })

  const stateMutation = useMutation({
    mutationFn: (input: { id: number; active: boolean; reason?: string }) =>
      input.active ? reactivateImage(input.id, input.reason) : archiveImage(input.id, input.reason),
    onSuccess: async (_data, input) => {
      await queryClient.invalidateQueries({ queryKey: ['images'] })
      await queryClient.invalidateQueries({ queryKey: ['image', input.id] })
      await queryClient.invalidateQueries({ queryKey: ['overview'] })
    },
  })

  const images = imagesQuery.data ?? []
  const hasFilters = onlyWarnings || includeInactive

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Biblioteca de imágenes"
        description="Carga múltiple con progreso, originales intactos, copias procesadas sin metadatos privados con reporte ExifTool verificable, calidad y advertencias de duplicados o similitud visual."
        icon={<IconImage className="size-6" />}
      />

      <ImageUploadPanel
        onUploaded={async () => {
          await queryClient.invalidateQueries({ queryKey: ['images'] })
          await queryClient.invalidateQueries({ queryKey: ['overview'] })
        }}
      />

      <section className="flex flex-col gap-4" aria-labelledby="library-title">
        <div className="flex flex-col gap-1">
          <h3 id="library-title" className="text-lg font-semibold tracking-tight">
            Imágenes cargadas
          </h3>
          <p className="text-sm leading-relaxed text-muted">
            {`${images.length} ${images.length === 1 ? 'imagen' : 'imágenes'}${
              hasFilters ? ' con los filtros seleccionados' : ' en la biblioteca'
            }. El original nunca se modifica; las advertencias no bloquean la carga y quedan registradas.`}
          </p>
        </div>

        <Card className="p-4">
          <Card.Content>
            <div className="flex flex-wrap items-center gap-6">
              <Checkbox
                id="images-only-warnings"
                isSelected={onlyWarnings}
                onChange={(selected) => setOnlyWarnings(selected)}
              >
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  Solo con advertencias
                </Checkbox.Content>
              </Checkbox>
              <Checkbox
                id="images-include-inactive"
                isSelected={includeInactive}
                onChange={(selected) => setIncludeInactive(selected)}
              >
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  Mostrar archivadas
                </Checkbox.Content>
              </Checkbox>
            </div>
          </Card.Content>
        </Card>

        {imagesQuery.isPending ? <LoadingCard label="Cargando biblioteca de imágenes…" /> : null}
        {imagesQuery.isError ? (
          <QueryErrorAlert title="No se pudieron cargar las imágenes" error={imagesQuery.error} />
        ) : null}
        {imagesQuery.isSuccess && images.length === 0 ? (
          <EmptyState icon={<IconImage className="size-5" />}>
            {hasFilters
              ? 'No hay imágenes que coincidan con los filtros seleccionados.'
              : 'Todavía no hay imágenes en la biblioteca. Arrastrá o seleccioná archivos para comenzar.'}
          </EmptyState>
        ) : null}
        {images.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {images.map((image) => (
              <ImageCard
                key={image.id}
                image={image}
                onOpenDetail={(imageId) => {
                  setDetailId(imageId)
                }}
                onRequestStateChange={(selected) => {
                  stateMutation.reset()
                  setStateModal({ image: selected })
                }}
              />
            ))}
          </div>
        ) : null}
      </section>

      {detailId !== null ? (
        <ImageDetailModal imageId={detailId} onClose={() => setDetailId(null)} />
      ) : null}

      {stateModal ? (
        <StateChangeModal
          isOpen
          onOpenChange={(open) => {
            if (!open) {
              stateMutation.reset()
              setStateModal(null)
            }
          }}
          title={stateModal.image.is_active ? 'Archivar imagen' : 'Reactivar imagen'}
          description={
            stateModal.image.is_active
              ? `La imagen "${stateModal.image.original_filename}" dejará de mostrarse en la biblioteca activa. Se conservan el original, la copia procesada, la miniatura y su reporte de metadatos.`
              : `La imagen "${stateModal.image.original_filename}" volverá a estar disponible en la biblioteca activa.`
          }
          confirmLabel={stateModal.image.is_active ? 'Archivar imagen' : 'Reactivar imagen'}
          destructive={stateModal.image.is_active}
          isPending={stateMutation.isPending}
          error={stateMutation.error}
          onConfirm={async (reason) => {
            await stateMutation.mutateAsync({
              id: stateModal.image.id,
              active: !stateModal.image.is_active,
              reason,
            })
          }}
        />
      ) : null}
    </div>
  )
}
