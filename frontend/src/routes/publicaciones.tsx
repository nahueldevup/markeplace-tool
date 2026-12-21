import { Alert, Button, Card, Input } from '@heroui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { FieldLabel } from '../components/FormControls'
import { IconMegaphone, IconPlus } from '../components/icons'
import { PageHeader } from '../components/PageHeader'
import { EmptyState, LoadingCard, QueryErrorAlert } from '../components/QueryFeedback'
import { SectionHeader } from '../components/SectionHeader'
import {
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '../components/Table'
import { listCategories, listProducts } from '../features/catalog/api'
import { listGroups, listSellers } from '../features/commercial/api'
import { listImages } from '../features/images/api'
import { createPublication, listPublications } from '../features/publications/api'
import { publicationStatusLabel } from '../features/publications/labels'
import { PublicationEditor } from '../features/publications/PublicationEditor'
import { getErrorMessage } from '../lib/api/errors'
import { formatDateTime } from '../lib/format'

export const Route = createFileRoute('/publicaciones')({
  component: PublicationsPage,
})

function PublicationsPage() {
  const queryClient = useQueryClient()
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [newName, setNewName] = useState('')

  const publicationsQuery = useQuery({
    queryKey: ['publications'],
    queryFn: () => listPublications(),
  })
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const productsQuery = useQuery({
    queryKey: ['products', { scope: 'publications' }],
    queryFn: () => listProducts(),
  })
  const sellersQuery = useQuery({
    queryKey: ['sellers', { includeInactive: false }],
    queryFn: () => listSellers(),
  })
  const groupsQuery = useQuery({ queryKey: ['seller-groups'], queryFn: listGroups })
  const imagesQuery = useQuery({
    queryKey: ['images', { onlyWarnings: false, includeInactive: false }],
    queryFn: () => listImages(),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      createPublication({
        name: newName.trim(),
        reason: 'Alta desde la pantalla de publicaciones',
      }),
    onSuccess: async (created) => {
      setNewName('')
      setSelectedId(created.id)
      await queryClient.invalidateQueries()
    },
  })

  const publications = publicationsQuery.data ?? []
  const selected = publications.find((publication) => publication.id === selectedId) ?? null
  const referenceDataPending =
    categoriesQuery.isPending ||
    productsQuery.isPending ||
    sellersQuery.isPending ||
    groupsQuery.isPending ||
    imagesQuery.isPending

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Publicaciones"
        description="Preparación de publicaciones: imágenes, datos sugeridos editables, vendedores reales, comparativa de variantes, validaciones y kit de publicación manual. Kova no publica ni envía nada automáticamente."
        icon={<IconMegaphone className="size-6" />}
      />

      <Card className="gap-4 p-5">
        <Card.Header className="flex-row items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-soft-foreground">
            <IconPlus className="size-4" />
          </span>
          <div className="flex flex-col gap-0.5">
            <Card.Title className="text-base font-semibold tracking-tight">
              Nueva publicación
            </Card.Title>
            <Card.Description>
              Creá un borrador y completá todo en una sola pantalla.
            </Card.Description>
          </div>
        </Card.Header>
        <Card.Content>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5 sm:max-w-md">
              <FieldLabel htmlFor="new-publication-name" isRequired>
                Título inicial
              </FieldLabel>
              <Input
                id="new-publication-name"
                value={newName}
                maxLength={200}
                placeholder="Ej.: Campera térmica impermeable"
                onChange={(event) => setNewName(event.target.value)}
              />
            </div>
            {createMutation.error ? (
              <Alert status="danger">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>No se pudo crear la publicación</Alert.Title>
                  <Alert.Description>{getErrorMessage(createMutation.error)}</Alert.Description>
                </Alert.Content>
              </Alert>
            ) : null}
            <div className="flex items-center justify-end border-t border-border/60 pt-4">
              <Button
                isDisabled={newName.trim() === '' || createMutation.isPending}
                onPress={() => void createMutation.mutateAsync().catch(() => undefined)}
              >
                {createMutation.isPending ? 'Creando…' : 'Crear publicación'}
              </Button>
            </div>
          </div>
        </Card.Content>
      </Card>

      <section className="flex flex-col gap-4" aria-labelledby="publication-list-title">
        <SectionHeader
          id="publication-list-title"
          title="Publicaciones preparadas"
          description="Cada edición conserva una versión inmutable de los datos usados."
          icon={<IconMegaphone className="size-[18px]" />}
        />

        {publicationsQuery.isPending ? <LoadingCard label="Cargando publicaciones…" /> : null}
        {publicationsQuery.isError ? (
          <QueryErrorAlert
            title="No se pudieron cargar las publicaciones"
            error={publicationsQuery.error}
          />
        ) : null}
        {publicationsQuery.isSuccess && publications.length === 0 ? (
          <EmptyState icon={<IconMegaphone className="size-5" />}>
            Todavía no hay publicaciones. Creá la primera con el formulario de arriba.
          </EmptyState>
        ) : null}
        {publications.length > 0 ? (
          <TableCard minWidthClass="min-w-[860px]">
            <TableHead>
              <TableHeaderCell>Publicación</TableHeaderCell>
              <TableHeaderCell>Estado</TableHeaderCell>
              <TableHeaderCell className="text-right">Vendedores</TableHeaderCell>
              <TableHeaderCell className="text-right">Imágenes</TableHeaderCell>
              <TableHeaderCell className="text-right">Versiones</TableHeaderCell>
              <TableHeaderCell>Actualizada</TableHeaderCell>
              <TableHeaderCell className="text-right">Acciones</TableHeaderCell>
            </TableHead>
            <TableBody>
              {publications.map((publication) => (
                <TableRow key={publication.id}>
                  <TableCell className="font-medium text-foreground">{publication.name}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-soft-foreground">
                      {publicationStatusLabel(publication.status)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {publication.seller_ids.length}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {publication.images.length}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {publication.versions.length}
                  </TableCell>
                  <TableCell className="text-xs text-muted">
                    {formatDateTime(publication.updated_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant={selectedId === publication.id ? 'secondary' : undefined}
                      onPress={() => setSelectedId(publication.id)}
                    >
                      {selectedId === publication.id ? 'Editando' : 'Abrir'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableCard>
        ) : null}
      </section>

      {selected ? (
        <section className="flex flex-col gap-4" aria-labelledby="publication-editor-title">
          <SectionHeader
            id="publication-editor-title"
            title={`Editando “${selected.name}”`}
            icon={<IconMegaphone className="size-[18px]" />}
          />
          {referenceDataPending ? (
            <LoadingCard label="Cargando catálogo, vendedores e imágenes…" />
          ) : (
            <PublicationEditor
              publication={selected}
              categories={categoriesQuery.data ?? []}
              products={productsQuery.data ?? []}
              sellers={sellersQuery.data ?? []}
              groups={groupsQuery.data ?? []}
              images={imagesQuery.data ?? []}
              onChanged={async () => {
                await queryClient.invalidateQueries()
              }}
            />
          )}
        </section>
      ) : null}
    </div>
  )
}
