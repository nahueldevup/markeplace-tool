import { Button, Card, Checkbox } from '@heroui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { IconMapPin, IconPlus, IconUsers } from '../../components/icons'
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
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '../../components/Table'
import {
  archiveSeller,
  listGroups,
  listSellers,
  reactivateSeller,
} from '../../features/commercial/api'
import { GroupFormModal } from '../../features/commercial/GroupFormModal'
import { SellerFormModal } from '../../features/commercial/SellerFormModal'
import type { SellerGroupRead, SellerRead } from '../../lib/api/types'

export const Route = createFileRoute('/vendedores/')({
  component: SellersPage,
})

function SellersPage() {
  const queryClient = useQueryClient()
  const [includeInactive, setIncludeInactive] = useState(false)
  const [sellerForm, setSellerForm] = useState<{
    isOpen: boolean
    seller: SellerRead | null
  }>({ isOpen: false, seller: null })
  const [groupForm, setGroupForm] = useState<{
    isOpen: boolean
    group: SellerGroupRead | null
  }>({ isOpen: false, group: null })
  const [stateModal, setStateModal] = useState<SellerRead | null>(null)

  const sellersQuery = useQuery({
    queryKey: ['sellers', { includeInactive }],
    queryFn: () => listSellers(includeInactive),
  })
  const groupsQuery = useQuery({
    queryKey: ['groups'],
    queryFn: listGroups,
  })

  // Para editar grupos se necesitan todos los vendedores (incluidos archivados),
  // así no se pierde membresía existente al guardar.
  const allSellersQuery = useQuery({
    queryKey: ['sellers', { includeInactive: true }],
    queryFn: () => listSellers(true),
  })

  const stateMutation = useMutation({
    mutationFn: async (input: { id: number; active: boolean; reason?: string }) =>
      input.active
        ? reactivateSeller(input.id, input.reason)
        : archiveSeller(input.id, input.reason),
    onSuccess: async () => {
      await queryClient.invalidateQueries()
    },
  })

  const sellers = sellersQuery.data ?? []
  const groups = groupsQuery.data ?? []
  const allSellers = allSellersQuery.data ?? sellers

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Vendedores y grupos"
        description="Red comercial configurable: sin límites de vendedores, grupos ni ubicaciones. Cada vendedor puede tener varias ubicaciones y pertenecer a varios grupos."
        icon={<IconUsers className="size-6" />}
        actions={
          <Button onPress={() => setSellerForm({ isOpen: true, seller: null })}>
            <IconPlus className="size-4" />
            Nuevo vendedor
          </Button>
        }
      />

      <section className="flex flex-col gap-4" aria-labelledby="sellers-title">
        <SectionHeader
          id="sellers-title"
          title="Vendedores"
          description="El stock se confirma por vendedor y variante. Los vendedores archivados no reciben stock nuevo y su stock deja de contar como disponibilidad confirmada."
          icon={<IconUsers className="size-[18px]" />}
          actions={
            <Checkbox
              id="include-inactive-sellers"
              isSelected={includeInactive}
              onChange={(selected) => setIncludeInactive(selected)}
            >
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                Incluir archivados
              </Checkbox.Content>
            </Checkbox>
          }
        />

        {sellersQuery.isPending ? <LoadingCard label="Cargando vendedores…" /> : null}
        {sellersQuery.isError ? (
          <QueryErrorAlert
            title="No se pudieron cargar los vendedores"
            error={sellersQuery.error}
          />
        ) : null}
        {sellersQuery.data && sellers.length === 0 ? (
          <EmptyState icon={<IconUsers className="size-5" />}>
            No hay vendedores{includeInactive ? '' : ' activos'} cargados. Creá el primero para
            empezar a confirmar stock.
          </EmptyState>
        ) : null}
        {sellers.length > 0 ? (
          <TableCard minWidthClass="min-w-[900px]">
            <TableHead>
              <TableHeaderCell>Vendedor</TableHeaderCell>
              <TableHeaderCell>Contacto</TableHeaderCell>
              <TableHeaderCell>Grupos</TableHeaderCell>
              <TableHeaderCell>Ubicaciones</TableHeaderCell>
              <TableHeaderCell>Stock confirmado</TableHeaderCell>
              <TableHeaderCell>Estado</TableHeaderCell>
              <TableHeaderCell className="text-right">Acciones</TableHeaderCell>
            </TableHead>
            <TableBody>
              {sellers.map((seller) => {
                const activeLocations = seller.locations.filter(
                  (location) => location.is_active,
                ).length
                return (
                  <TableRow key={seller.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-xs font-semibold text-accent-soft-foreground">
                          {seller.name.slice(0, 1).toUpperCase()}
                        </span>
                        <Link
                          to="/vendedores/$sellerId"
                          params={{ sellerId: String(seller.id) }}
                          className="font-medium text-foreground transition-colors hover:text-accent"
                        >
                          {seller.name}
                        </Link>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col text-xs text-muted">
                        <span className="text-foreground">
                          {seller.contact_name ?? 'Sin contacto'}
                        </span>
                        {seller.phone ? <span>{seller.phone}</span> : null}
                        {seller.email ? <span>{seller.email}</span> : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      {seller.groups.length === 0 ? (
                        <span className="text-xs text-muted">Sin grupos</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {seller.groups.map((group) => (
                            <span
                              key={group.id}
                              className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-soft-foreground"
                            >
                              {group.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-sm tabular-nums">
                      {activeLocations} activa{activeLocations === 1 ? '' : 's'}{' '}
                      <span className="text-xs text-muted">
                        / {seller.locations.length} total
                        {seller.locations.length === 1 ? '' : 'es'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col text-xs">
                        <span className="font-semibold text-foreground tabular-nums">
                          {seller.confirmed_units} unidades
                        </span>
                        <span className="text-muted">
                          {seller.stock_record_count} registro
                          {seller.stock_record_count === 1 ? '' : 's'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <EntityStatusChip isActive={seller.is_active} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onPress={() => setSellerForm({ isOpen: true, seller })}
                        >
                          Editar
                        </Button>
                        <Button
                          size="sm"
                          variant={seller.is_active ? 'danger-soft' : 'secondary'}
                          onPress={() => {
                            stateMutation.reset()
                            setStateModal(seller)
                          }}
                        >
                          {seller.is_active ? 'Archivar' : 'Reactivar'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </TableCard>
        ) : null}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="groups-title">
        <SectionHeader
          id="groups-title"
          title="Grupos"
          description="Agrupaciones configurables para organizar a los vendedores. La membresía se puede gestionar desde el grupo o desde cada vendedor."
          icon={<IconMapPin className="size-[18px]" />}
          actions={
            <Button variant="secondary" onPress={() => setGroupForm({ isOpen: true, group: null })}>
              <IconPlus className="size-4" />
              Nuevo grupo
            </Button>
          }
        />

        {groupsQuery.isPending ? <LoadingCard label="Cargando grupos…" /> : null}
        {groupsQuery.isError ? (
          <QueryErrorAlert title="No se pudieron cargar los grupos" error={groupsQuery.error} />
        ) : null}
        {groupsQuery.data && groups.length === 0 ? (
          <EmptyState icon={<IconUsers className="size-5" />}>
            Todavía no hay grupos. Creá uno y asignale vendedores.
          </EmptyState>
        ) : null}
        {groups.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {groups.map((group) => (
              <Card key={group.id} className="h-full gap-4 p-5 transition-shadow hover:shadow-lg">
                <Card.Header className="flex-row items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-foreground">
                      <IconUsers className="size-5" />
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <Card.Title className="text-base font-semibold tracking-tight">
                        {group.name}
                      </Card.Title>
                      <Card.Description>
                        {group.sellers.length} integrante
                        {group.sellers.length === 1 ? '' : 's'}
                      </Card.Description>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => setGroupForm({ isOpen: true, group })}
                  >
                    Editar
                  </Button>
                </Card.Header>
                <Card.Content className="gap-3">
                  {group.description ? (
                    <p className="text-sm leading-relaxed text-muted">{group.description}</p>
                  ) : null}
                  {group.sellers.length === 0 ? (
                    <p className="text-sm text-muted">Sin integrantes asignados.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {group.sellers.map((seller) => (
                        <span
                          key={seller.id}
                          className="inline-flex items-center rounded-full border border-border/80 bg-surface-secondary px-2.5 py-0.5 text-xs text-foreground"
                        >
                          {seller.name}
                          {seller.is_active ? '' : ' (archivado)'}
                        </span>
                      ))}
                    </div>
                  )}
                </Card.Content>
              </Card>
            ))}
          </div>
        ) : null}
      </section>

      <SellerFormModal
        isOpen={sellerForm.isOpen}
        onOpenChange={(isOpen) => setSellerForm((previous) => ({ ...previous, isOpen }))}
        seller={sellerForm.seller}
        groups={groups}
      />
      <GroupFormModal
        isOpen={groupForm.isOpen}
        onOpenChange={(isOpen) => setGroupForm((previous) => ({ ...previous, isOpen }))}
        group={groupForm.group}
        sellers={allSellers}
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
          title={stateModal.is_active ? 'Archivar vendedor' : 'Reactivar vendedor'}
          description={
            stateModal.is_active
              ? `"${stateModal.name}" dejará de recibir stock nuevo y su stock dejará de contar como disponibilidad confirmada. Se conservan sus datos e historial.`
              : `"${stateModal.name}" volverá a operar y su stock confirmado volverá a contar.`
          }
          confirmLabel={stateModal.is_active ? 'Archivar vendedor' : 'Reactivar vendedor'}
          destructive={stateModal.is_active}
          isPending={stateMutation.isPending}
          error={stateMutation.error}
          onConfirm={async (reason) => {
            await stateMutation.mutateAsync({
              id: stateModal.id,
              active: !stateModal.is_active,
              reason,
            })
          }}
        />
      ) : null}
    </div>
  )
}
