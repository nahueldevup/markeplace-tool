import { vi } from 'vitest'

export type ApiHandler = (request: Request, url: URL) => Response | Promise<Response>

export function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function stubApi(handlers: Record<string, ApiHandler>): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url, 'http://localhost')
    const key = `${request.method.toUpperCase()} ${url.pathname}`
    const handler = handlers[key]
    if (!handler) {
      return jsonResponse({ detail: `Sin mock para ${key}`, code: 'not_found' }, 404)
    }
    return handler(request, url)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function readJsonBody(request: Request): Promise<unknown> {
  return request.clone().json()
}
