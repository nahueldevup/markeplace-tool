import { Button, Card, Input } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { FieldLabel, nativeSelectClassName } from '../components/FormControls'
import { IconClipboardList } from '../components/icons'
import { PageHeader } from '../components/PageHeader'
import { EmptyState, LoadingCard, QueryErrorAlert } from '../components/QueryFeedback'
import {
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '../components/Table'
import { listChanges, listEvents } from '../features/audit/api'
import {
  entityTypeLabel,
  eventTypeLabel,
  fieldLabel,
  formatChangeValue,
  formatDateTime,
  formatPayload,
} from '../lib/format'

export const Route = createFileRoute('/bitacora')({
  component: AuditPage,
})

type AuditTab = 'changes' | 'events'

const PAGE_SIZE = 25

const ENTITY_TYPES = [
  'category',
  'product',
  'product_variant',
  'seller',
  'seller_group',
  'location',
  'seller_stock',
  'image_asset',
  'publication',
  'publication_version',
] as const

function AuditPage() {
  const [tab, setTab] = useState<AuditTab>('changes')
  const [entityType, setEntityType] = useState('')
  const [entityIdText, setEntityIdText] = useState('')
  const [offset, setOffset] = useState(0)

  const parsedEntityId =
    entityIdText.trim() !== '' && /^\d+$/.test(entityIdText.trim())
      ? Number(entityIdText.trim())
      : undefined
  const hasInvalidEntityId =
    entityIdText.trim() !== '' && (parsedEntityId === undefined || parsedEntityId <= 0)

  const filters = {
    entityType: entityType || undefined,
    entityId: hasInvalidEntityId ? undefined : parsedEntityId,
    limit: PAGE_SIZE,
    offset,
  }

  const changesQuery = useQuery({
    queryKey: ['audit', 'changes', filters],
    queryFn: () => listChanges(filters),
    enabled: tab === 'changes' && !hasInvalidEntityId,
  })
  const eventsQuery = useQuery({
    queryKey: ['audit', 'events', filters],
    queryFn: () => listEvents(filters),
    enabled: tab === 'events' && !hasInvalidEntityId,
  })

  const activeQuery = tab === 'changes' ? changesQuery : eventsQuery
  const page = activeQuery.data
  const total = page?.total ?? 0
  const itemCount = page?.items.length ?? 0
  const rangeStart = itemCount > 0 ? offset + 1 : 0
  const rangeEnd = offset + itemCount
  const hasPrevious = offset > 0
  const hasNext = page ? rangeEnd < total : false

  const resetPagination = () => setOffset(0)

  const tabButtonClass = (isActive: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-surface text-accent-soft-foreground shadow-surface'
        : 'text-muted hover:text-foreground'
    }`

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Bitácora"
        description="Auditoría de todas las mutaciones: qué cambió, valor anterior y nuevo, autor, fecha y motivo. Los eventos registran cada operación de dominio."
        icon={<IconClipboardList className="size-6" />}
      />

      <Card className="gap-4 p-5">
        <Card.Content>
          <div className="flex flex-col gap-4">
            <div
              role="tablist"
              aria-label="Tipo de registro de auditoría"
              className="flex w-fit gap-1 rounded-xl border border-border bg-surface-secondary p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'changes'}
                className={tabButtonClass(tab === 'changes')}
                onClick={() => {
                  setTab('changes')
                  resetPagination()
                }}
              >
                Cambios de campos
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'events'}
                className={tabButtonClass(tab === 'events')}
                onClick={() => {
                  setTab('events')
                  resetPagination()
                }}
              >
                Eventos
              </button>
            </div>

            <div className="grid gap-3 border-t border-border/60 pt-4 md:grid-cols-[240px_180px_auto] md:items-end">
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="audit-entity-type">Entidad</FieldLabel>
                <select
                  id="audit-entity-type"
                  className={nativeSelectClassName}
                  value={entityType}
                  onChange={(event) => {
                    setEntityType(event.target.value)
                    resetPagination()
                  }}
                >
                  <option value="">Todas las entidades</option>
                  {ENTITY_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {entityTypeLabel(type)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="audit-entity-id">ID de entidad</FieldLabel>
                <Input
                  id="audit-entity-id"
                  value={entityIdText}
                  onChange={(event) => {
                    setEntityIdText(event.target.value)
                    resetPagination()
                  }}
                  placeholder="Opcional, ej.: 12"
                  inputMode="numeric"
                />
              </div>
              {entityType || entityIdText ? (
                <div className="pb-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      setEntityType('')
                      setEntityIdText('')
                      resetPagination()
                    }}
                  >
                    Limpiar filtros
                  </Button>
                </div>
              ) : null}
            </div>

            {hasInvalidEntityId ? (
              <p className="text-sm text-danger" role="alert">
                El ID de entidad debe ser un número entero positivo.
              </p>
            ) : null}
          </div>
        </Card.Content>
      </Card>

      {!hasInvalidEntityId && activeQuery.isPending ? (
        <LoadingCard label="Cargando bitácora…" />
      ) : null}
      {!hasInvalidEntityId && activeQuery.isError ? (
        <QueryErrorAlert title="No se pudo cargar la bitácora" error={activeQuery.error} />
      ) : null}
      {!hasInvalidEntityId && page && itemCount === 0 ? (
        <EmptyState icon={<IconClipboardList className="size-5" />}>
          No hay registros para los filtros seleccionados.
        </EmptyState>
      ) : null}

      {!hasInvalidEntityId && page && itemCount > 0 && tab === 'changes' ? (
        <TableCard minWidthClass="min-w-[1040px]">
          <TableHead>
            <TableHeaderCell>Fecha</TableHeaderCell>
            <TableHeaderCell>Autor</TableHeaderCell>
            <TableHeaderCell>Entidad</TableHeaderCell>
            <TableHeaderCell>Campo</TableHeaderCell>
            <TableHeaderCell>Anterior</TableHeaderCell>
            <TableHeaderCell>Nuevo</TableHeaderCell>
            <TableHeaderCell>Motivo</TableHeaderCell>
          </TableHead>
          <TableBody>
            {changesQuery.data?.items.map((item) => (
              <TableRow key={item.id} className="align-top">
                <TableCell className="text-xs whitespace-nowrap text-muted">
                  {formatDateTime(item.changed_at)}
                </TableCell>
                <TableCell className="text-xs">{item.author}</TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  {entityTypeLabel(item.entity_type)}{' '}
                  <span className="text-muted">#{item.entity_id}</span>
                </TableCell>
                <TableCell className="text-xs font-medium whitespace-nowrap">
                  {fieldLabel(item.field)}
                </TableCell>
                <TableCell className="max-w-56">
                  <span className="block font-mono text-xs break-words text-muted">
                    {formatChangeValue(item.old_value)}
                  </span>
                </TableCell>
                <TableCell className="max-w-56">
                  <span className="block font-mono text-xs break-words">
                    {formatChangeValue(item.new_value)}
                  </span>
                </TableCell>
                <TableCell className="max-w-56 text-xs text-muted">{item.reason ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </TableCard>
      ) : null}

      {!hasInvalidEntityId && page && itemCount > 0 && tab === 'events' ? (
        <TableCard minWidthClass="min-w-[980px]">
          <TableHead>
            <TableHeaderCell>Fecha</TableHeaderCell>
            <TableHeaderCell>Actor</TableHeaderCell>
            <TableHeaderCell>Evento</TableHeaderCell>
            <TableHeaderCell>Entidad</TableHeaderCell>
            <TableHeaderCell>Detalles</TableHeaderCell>
          </TableHead>
          <TableBody>
            {eventsQuery.data?.items.map((event) => (
              <TableRow key={event.id} className="align-top">
                <TableCell className="text-xs whitespace-nowrap text-muted">
                  {formatDateTime(event.occurred_at)}
                </TableCell>
                <TableCell className="text-xs">{event.actor}</TableCell>
                <TableCell>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-medium text-foreground">
                      {eventTypeLabel(event.event_type)}
                    </span>
                    <span className="font-mono text-[11px] text-muted">{event.event_type}</span>
                  </div>
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  {entityTypeLabel(event.entity_type)}{' '}
                  <span className="text-muted">#{event.entity_id}</span>
                </TableCell>
                <TableCell className="max-w-md">
                  <span className="block font-mono text-xs break-words text-muted">
                    {formatPayload(event.payload)}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </TableCard>
      ) : null}

      {!hasInvalidEntityId && page && total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">
            Mostrando {rangeStart}–{rangeEnd} de {total} registro{total === 1 ? '' : 's'}
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onPress={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
              isDisabled={!hasPrevious}
            >
              Anterior
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onPress={() => setOffset((current) => current + PAGE_SIZE)}
              isDisabled={!hasNext}
            >
              Siguiente
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
