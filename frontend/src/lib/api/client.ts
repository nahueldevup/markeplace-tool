import createClient from 'openapi-fetch'
import type { paths } from './schema'

export const api = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_URL || window.location.origin,
  // Resolución diferida: permite sustituir fetch en tests y mantiene el comportamiento nativo.
  fetch: (request) => globalThis.fetch(request),
})
