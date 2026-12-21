import { Alert, Button, Card } from '@heroui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { IconFileText, IconMapPin, IconPlus, IconUsers } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import {
  EmptyState,
  EntityStatusChip,
  LoadingCard,
  QueryErrorAlert,
} from '../../components/QueryFeedback'
import { SectionHeader } from '../../components/SectionHeader'
import { StateChangeModal } from '../../components/StateChangeModal'
import {
  archiveSeller,
  getSeller,
  listGroups,
  reactivateSeller,
  updateLocation,
} from '../../features/commercial/api'
import { LocationFormModal } from '../../features/commercial/LocationFormModal'
import { SellerFormModal } from '../../features/commercial/SellerFormModal'
import type { LocationRead } from '../../lib/api/types'
import { formatDateTime } from '../../lib/format'

export const Route = createFileRoute('/vendedores/$sellerId')({
  component: SellerDetailPage,
})

type StateModalState = { kind: 'seller' } | { kind: 'location'; location: LocationRead }

function BackToSellersLink() {
  return (
    <Link
      to="/vendedores"
      className="inline-flex w-fit items-center rounded-lg text-sm font-medium text-muted transition-colors hover:text-foreground"
    >
      ← Volver a vendedores
    </Link>
  )
}

function locationAddress(location: LocationRead): string {
  const parts = [
    location.address_line,
    location.city,
    location.region,
    location.country,
    location.postal_code,
  ].filter((part) => Boolean(part))
  return parts.length > 0 ? parts.join(', ') : 'Sin dirección cargada'
}

function SellerDetailPage() {
  const { sellerId } = Route.useParams()
  const numericId = Number(sellerId)
  const isValidId = Number.isInteger(numericId) && numericId > 0
  const queryClient = useQueryClient()
  const [sellerEditOpen, setSellerEditOpen] = useState(false)
  const [locationForm, setLocationForm] = useState<{
    isOpen: boolean
    location: LocationRead | null
  }>({ isOpen: false, location: null })
  const [stateModal, setStateModal] = useState<StateModalState | null>(null)

  const sellerQuery = useQuery({
    queryKey: ['seller', numericId],
    queryFn: () => getSeller(numericId),
    enabled: isValidId,
  })
  const groupsQuery = useQuery({
    queryKey: ['groups'],
    queryFn: listGroups,
  })

  const stateMutation = useMutation({
    mutationFn: async (input: {
      kind: 'seller' | 'location'
      id: number
      active: boolean
      reason?: string
    }) => {
      if (input.kind === 'seller') {
        return input.active
          ? reactivateSeller(input.id, input.reason)
          : archiveSeller(input.id, input.reason)
      }
      return updateLocation(input.id, { is_active: input.active, reason: input.reason })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries()
    },
  })

  if (!isValidId) {
    return (
      <div className="flex flex-col gap-4">
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Identificador inválido</Alert.Title>
            <Alert.Description>El vendedor solicitado no existe.</Alert.Description>
          </Alert.Content>
        </Alert>
        <BackToSellersLink />
      </div>
    )
  }

  if (sellerQuery.isPending) {
    return <LoadingCard label="Cargando vendedor…" />
  }

  if (sellerQuery.isError || !sellerQuery.data) {
    return (
      <div className="flex flex-col gap-4">
        <QueryErrorAlert title="No se pudo cargar el vendedor" error={sellerQuery.error} />
        <BackToSellersLink />
      </div>
    )
  }

  const seller = sellerQuery.data
  const groups = groupsQuery.data ?? []
  const activeLocations = seller.locations.filter((location) => location.is_active)

  return (
    <div className="flex flex-col gap-8">
      <BackToSellersLink />

      <PageHeader
        title={seller.name}
        description="Ficha del vendedor, membresía de grupos y ubicaciones."
        icon={<IconUsers className="size-6" />}
        actions={
          <>
            <Link
              to="/bitacora"
              className="inline-flex h-9 items-center gap-1.5 rounded-3xl border border-border px-3 text-sm font-medium text-foreground transition-colors hover:bg-default-soft"
            >
              <IconFileText className="size-4" />
              Ver bitácora
            </Link>
            <Button variant="secondary" onPress={() => setSellerEditOpen(true)}>
              Editar vendedor
            </Button>
            <Button
              variant={seller.is_active ? 'danger-soft' : 'primary'}
              onPress={() => {
                stateMutation.reset()
                setStateModal({ kind: 'seller' })
              }}
            >
              {seller.is_active ? 'Archivar vendedor' : 'Reactivar vendedor'}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <EntityStatusChip isActive={seller.is_active} />
        {seller.groups.length === 0 ? (
          <span className="text-xs text-muted">Sin grupos asignados</span>
        ) : (
          seller.groups.map((group) => (
            <span
              key={group.id}
              className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-soft-foreground"
            >
              {group.name}
            </span>
          ))
        )}
      </div>

      {!seller.is_active ? (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Vendedor archivado</Alert.Title>
            <Alert.Description>
              No puede recibir stock nuevo y su stock no cuenta como disponibilidad confirmada. Las
              ubicaciones existentes se conservan y podés editarlas.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <Card className="gap-4 p-5">
        <Card.Header className="flex-row items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-muted">
            <IconFileText className="size-4" />
          </span>
          <Card.Title className="text-base font-semibold tracking-tight">
            Datos de contacto y stock
          </Card.Title>
        </Card.Header>
        <Card.Content className="gap-4">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                Persona de contacto
              </dt>
              <dd className="text-sm text-foreground">{seller.contact_name ?? 'Sin contacto'}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                Teléfono
              </dt>
              <dd className="text-sm text-foreground">{seller.phone ?? 'Sin teléfono'}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                Email
              </dt>
              <dd className="text-sm break-all text-foreground">{seller.email ?? 'Sin email'}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                Stock confirmado
              </dt>
              <dd className="text-sm font-medium text-foreground">
                {seller.confirmed_units} unidades · {seller.stock_record_count} registro
                {seller.stock_record_count === 1 ? '' : 's'}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:col-span-2">
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                Notas internas
              </dt>
              <dd className="text-sm whitespace-pre-line text-foreground">
                {seller.notes ?? 'Sin notas'}
              </dd>
            </div>
          </dl>
          <p className="border-t border-border/70 pt-3 text-xs text-muted">
            Creado {formatDateTime(seller.created_at)} · Actualizado{' '}
            {formatDateTime(seller.updated_at)}
          </p>
        </Card.Content>
      </Card>

      <section className="flex flex-col gap-4" aria-labelledby="locations-title">
        <SectionHeader
          id="locations-title"
          title="Ubicaciones"
          description={`${activeLocations.length} activa${activeLocations.length === 1 ? '' : 's'} de ${seller.locations.length} total${seller.locations.length === 1 ? '' : 'es'}. Las ubicaciones se archivan sin eliminarse.`}
          icon={<IconMapPin className="size-[18px]" />}
          actions={
            <Button
              onPress={() => setLocationForm({ isOpen: true, location: null })}
              isDisabled={!seller.is_active}
            >
              <IconPlus className="size-4" />
              Agregar ubicación
            </Button>
          }
        />

        {!seller.is_active ? (
          <p className="text-xs text-muted">
            Reactivá el vendedor para poder agregar ubicaciones nuevas.
          </p>
        ) : null}

        {seller.locations.length === 0 ? (
          <EmptyState icon={<IconMapPin className="size-5" />}>
            Este vendedor todavía no tiene ubicaciones cargadas.
          </EmptyState>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {seller.locations.map((location) => (
              <Card
                key={location.id}
                className="h-full gap-4 p-5 transition-shadow hover:shadow-lg"
              >
                <Card.Header className="flex-row items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-foreground">
                      <IconMapPin className="size-5" />
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <Card.Title className="text-base font-semibold tracking-tight">
                        {location.label}
                      </Card.Title>
                      <Card.Description>{locationAddress(location)}</Card.Description>
                    </div>
                  </div>
                  <EntityStatusChip
                    isActive={location.is_active}
                    activeLabel="Activa"
                    inactiveLabel="Archivada"
                  />
                </Card.Header>
                <Card.Content className="gap-3">
                  {location.notes ? (
                    <p className="text-sm leading-relaxed whitespace-pre-line text-muted">
                      {location.notes}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={() => setLocationForm({ isOpen: true, location })}
                    >
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant={location.is_active ? 'danger-soft' : 'secondary'}
                      onPress={() => {
                        stateMutation.reset()
                        setStateModal({ kind: 'location', location })
                      }}
                    >
                      {location.is_active ? 'Desactivar' : 'Activar'}
                    </Button>
                  </div>
                </Card.Content>
              </Card>
            ))}
          </div>
        )}
      </section>

      <SellerFormModal
        isOpen={sellerEditOpen}
        onOpenChange={setSellerEditOpen}
        seller={seller}
        groups={groups}
      />
      <LocationFormModal
        isOpen={locationForm.isOpen}
        onOpenChange={(isOpen) => setLocationForm((previous) => ({ ...previous, isOpen }))}
        sellerId={seller.id}
        location={locationForm.location}
      />
      {stateModal ? (
        <StateChangeModal
          isOpen
          onOpenChange={(open) => {
            if (!open) {
              stateMutation.reset()
              setStateModal(null)
            }
          }}
          title={
            stateModal.kind === 'seller'
              ? seller.is_active
                ? 'Archivar vendedor'
                : 'Reactivar vendedor'
              : stateModal.location.is_active
                ? 'Desactivar ubicación'
                : 'Activar ubicación'
          }
          description={
            stateModal.kind === 'seller'
              ? seller.is_active
                ? `"${seller.name}" dejará de recibir stock nuevo y su stock dejará de contar como disponibilidad confirmada. Se conservan sus datos e historial.`
                : `"${seller.name}" volverá a operar y su stock confirmado volverá a contar.`
              : stateModal.location.is_active
                ? `La ubicación "${stateModal.location.label}" dejará de ofrecerse como punto de operación. Se conserva su historial.`
                : `La ubicación "${stateModal.location.label}" volverá a estar disponible para operar.`
          }
          confirmLabel={
            stateModal.kind === 'seller'
              ? seller.is_active
                ? 'Archivar vendedor'
                : 'Reactivar vendedor'
              : stateModal.location.is_active
                ? 'Desactivar ubicación'
                : 'Activar ubicación'
          }
          destructive={
            stateModal.kind === 'seller' ? seller.is_active : stateModal.location.is_active
          }
          isPending={stateMutation.isPending}
          error={stateMutation.error}
          onConfirm={async (reason) => {
            if (stateModal.kind === 'seller') {
              await stateMutation.mutateAsync({
                kind: 'seller',
                id: seller.id,
                active: !seller.is_active,
                reason,
              })
            } else {
              await stateMutation.mutateAsync({
                kind: 'location',
                id: stateModal.location.id,
                active: !stateModal.location.is_active,
                reason,
              })
            }
          }}
        />
      ) : null}
    </div>
  )
}
