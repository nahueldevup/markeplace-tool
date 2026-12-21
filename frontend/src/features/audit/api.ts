import { api } from '../../lib/api/client'
import { unwrap } from '../../lib/api/errors'
import type { AuditEventPage, ChangeLogPage, OverviewRead } from '../../lib/api/types'

export function getOverview(): Promise<OverviewRead> {
  return unwrap(api.GET('/api/v1/overview'), 'No se pudo cargar el resumen comercial')
}

export type AuditFilters = {
  entityType?: string
  entityId?: number
  limit?: number
  offset?: number
}

export function listChanges(filters: AuditFilters = {}): Promise<ChangeLogPage> {
  const query: {
    entity_type?: string
    entity_id?: number
    limit?: number
    offset?: number
  } = {}
  if (filters.entityType) {
    query.entity_type = filters.entityType
  }
  if (filters.entityId) {
    query.entity_id = filters.entityId
  }
  if (filters.limit !== undefined) {
    query.limit = filters.limit
  }
  if (filters.offset !== undefined) {
    query.offset = filters.offset
  }
  return unwrap(
    api.GET('/api/v1/audit/changes', { params: { query } }),
    'No se pudieron cargar los cambios',
  )
}

export function listEvents(filters: AuditFilters = {}): Promise<AuditEventPage> {
  const query: {
    entity_type?: string
    entity_id?: number
    limit?: number
    offset?: number
  } = {}
  if (filters.entityType) {
    query.entity_type = filters.entityType
  }
  if (filters.entityId) {
    query.entity_id = filters.entityId
  }
  if (filters.limit !== undefined) {
    query.limit = filters.limit
  }
  if (filters.offset !== undefined) {
    query.offset = filters.offset
  }
  return unwrap(
    api.GET('/api/v1/audit/events', { params: { query } }),
    'No se pudieron cargar los eventos',
  )
}
