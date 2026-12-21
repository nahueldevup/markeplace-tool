export class ApiError extends Error {
  status: number | undefined

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function formatValidationItem(item: unknown): string | null {
  if (!item || typeof item !== 'object') {
    return null
  }
  const record = item as { msg?: unknown; loc?: unknown }
  if (typeof record.msg !== 'string') {
    return null
  }
  const location = Array.isArray(record.loc)
    ? record.loc.filter((part) => part !== 'body').join('.')
    : ''
  return location ? `${location}: ${record.msg}` : record.msg
}

export function extractApiErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === 'string' && payload.trim()) {
    return payload
  }
  if (payload && typeof payload === 'object') {
    const detail = (payload as { detail?: unknown }).detail
    if (typeof detail === 'string' && detail.trim()) {
      return detail
    }
    if (Array.isArray(detail)) {
      const messages = detail
        .map(formatValidationItem)
        .filter((message): message is string => Boolean(message))
      if (messages.length > 0) {
        return messages.join(' · ')
      }
    }
  }
  return fallback
}

export function getErrorMessage(error: unknown, fallback = 'Ocurrió un error inesperado'): string {
  if (error instanceof ApiError) {
    return error.message
  }
  if (error instanceof TypeError) {
    return 'No se pudo conectar con la API. Verificá que el backend esté corriendo.'
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message
  }
  return fallback
}

export type ApiResult<T> = {
  data?: T
  error?: unknown
  response: Response
}

export async function unwrap<T>(request: Promise<ApiResult<T>>, fallback: string): Promise<T> {
  const { data, error, response } = await request
  if (error !== undefined || !response.ok || data === undefined) {
    throw new ApiError(extractApiErrorMessage(error, fallback), response.status)
  }
  return data
}
