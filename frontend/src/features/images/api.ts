import { api } from '../../lib/api/client'
import { ApiError, extractApiErrorMessage, unwrap } from '../../lib/api/errors'
import type { ImageAssetDetailRead, ImageAssetRead } from '../../lib/api/types'

export type ImageFilters = {
  includeInactive?: boolean
  onlyWarnings?: boolean
}

export type ImageFileKind = 'original' | 'processed' | 'thumbnail'

function apiBase(): string {
  const configured = import.meta.env.VITE_API_URL
  return configured ? configured.replace(/\/$/, '') : ''
}

export function imageFileUrl(imageId: number, kind: ImageFileKind): string {
  return `${apiBase()}/api/v1/images/${imageId}/file/${kind}`
}

export function listImages(filters: ImageFilters = {}): Promise<ImageAssetRead[]> {
  const query: { include_inactive?: boolean; only_warnings?: boolean } = {}
  if (filters.includeInactive) {
    query.include_inactive = true
  }
  if (filters.onlyWarnings) {
    query.only_warnings = true
  }
  return unwrap(
    api.GET('/api/v1/images', { params: { query } }),
    'No se pudieron cargar las imágenes',
  )
}

export function getImage(imageId: number): Promise<ImageAssetDetailRead> {
  return unwrap(
    api.GET('/api/v1/images/{image_id}', {
      params: { path: { image_id: imageId } },
    }),
    'No se pudo cargar la imagen',
  )
}

export function archiveImage(imageId: number, reason?: string): Promise<ImageAssetRead> {
  return unwrap(
    api.POST('/api/v1/images/{image_id}/archive', {
      params: { path: { image_id: imageId } },
      body: { reason: reason ?? null },
    }),
    'No se pudo archivar la imagen',
  )
}

export function reactivateImage(imageId: number, reason?: string): Promise<ImageAssetRead> {
  return unwrap(
    api.POST('/api/v1/images/{image_id}/reactivate', {
      params: { path: { image_id: imageId } },
      body: { reason: reason ?? null },
    }),
    'No se pudo reactivar la imagen',
  )
}

export type UploadImageOptions = {
  reason?: string
  onProgress?: (percent: number) => void
}

function parseResponsePayload(responseText: string): unknown {
  if (!responseText) {
    return undefined
  }
  try {
    return JSON.parse(responseText)
  } catch {
    return responseText
  }
}

/**
 * Sube una imagen con progreso real de carga mediante XMLHttpRequest.
 * El procesamiento (original intacto, copia limpia, calidad y duplicados) ocurre en el backend.
 */
export function uploadImage(
  file: File,
  options: UploadImageOptions = {},
): Promise<ImageAssetDetailRead> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const reason = options.reason?.trim()
    const query = reason ? `?reason=${encodeURIComponent(reason)}` : ''
    xhr.open('POST', `${apiBase()}/api/v1/images${query}`)

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const percent = Math.min(100, Math.round((event.loaded / event.total) * 100))
        options.onProgress?.(percent)
      }
    }
    xhr.onerror = () => {
      reject(
        new ApiError('No se pudo conectar con la API. Verificá que el backend esté corriendo.'),
      )
    }
    xhr.onabort = () => {
      reject(new ApiError('La carga de la imagen fue cancelada'))
    }
    xhr.onload = () => {
      const payload = parseResponsePayload(xhr.responseText)
      if (xhr.status >= 200 && xhr.status < 300 && payload !== undefined) {
        options.onProgress?.(100)
        resolve(payload as ImageAssetDetailRead)
        return
      }
      reject(
        new ApiError(
          extractApiErrorMessage(payload, `No se pudo subir "${file.name}"`),
          xhr.status || undefined,
        ),
      )
    }

    const formData = new FormData()
    formData.append('file', file)
    xhr.send(formData)
  })
}
