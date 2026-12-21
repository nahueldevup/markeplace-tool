import { api } from '../../lib/api/client'
import { unwrap } from '../../lib/api/errors'
import type {
  PublicationCreate,
  PublicationImageAssignment,
  PublicationRead,
  PublicationStatusRequest,
  PublicationUpdate,
} from '../../lib/api/types'

export function listPublications(status?: string): Promise<PublicationRead[]> {
  const query: { status?: string } = {}
  if (status) {
    query.status = status
  }
  return unwrap(
    api.GET('/api/v1/publications', { params: { query } }),
    'No se pudieron cargar las publicaciones',
  )
}

export function getPublication(publicationId: number): Promise<PublicationRead> {
  return unwrap(
    api.GET('/api/v1/publications/{publication_id}', {
      params: { path: { publication_id: publicationId } },
    }),
    'No se pudo cargar la publicación',
  )
}

export function createPublication(payload: PublicationCreate): Promise<PublicationRead> {
  return unwrap(
    api.POST('/api/v1/publications', { body: payload }),
    'No se pudo crear la publicación',
  )
}

export function updatePublication(
  publicationId: number,
  payload: PublicationUpdate,
): Promise<PublicationRead> {
  return unwrap(
    api.PATCH('/api/v1/publications/{publication_id}', {
      params: { path: { publication_id: publicationId } },
      body: payload,
    }),
    'No se pudo guardar la publicación',
  )
}

export function setPublicationStatus(
  publicationId: number,
  payload: PublicationStatusRequest,
): Promise<PublicationRead> {
  return unwrap(
    api.POST('/api/v1/publications/{publication_id}/status', {
      params: { path: { publication_id: publicationId } },
      body: payload,
    }),
    'No se pudo cambiar el estado de la publicación',
  )
}

export function assignPublicationImages(
  publicationId: number,
  payload: PublicationImageAssignment,
): Promise<PublicationRead> {
  return unwrap(
    api.POST('/api/v1/publications/{publication_id}/images', {
      params: { path: { publication_id: publicationId } },
      body: payload,
    }),
    'No se pudieron asignar las imágenes',
  )
}

export function getPublicationIssues(publicationId: number): Promise<string[]> {
  return unwrap(
    api.GET('/api/v1/publications/{publication_id}/issues', {
      params: { path: { publication_id: publicationId } },
    }),
    'No se pudo validar la publicación',
  )
}
