import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithQueryClient } from '../../test/render'
import { HealthPanel } from './HealthPanel'

const healthPayload = {
  status: 'ok',
  service: 'Kova Manager API',
  version: '0.1.0',
  database: { status: 'ok', detail: 'PostgreSQL operativa' },
  exiftool: { status: 'ok', detail: 'ExifTool 13.5' },
}

function stubFetch(payload: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('HealthPanel', () => {
  it('muestra el estado de la API, PostgreSQL y ExifTool', async () => {
    stubFetch(healthPayload)
    renderWithQueryClient(<HealthPanel />)

    expect(await screen.findByText(/Kova Manager API · versión 0\.1\.0/)).toBeInTheDocument()
    expect(screen.getByText('PostgreSQL operativa')).toBeInTheDocument()
    expect(screen.getByText('ExifTool 13.5')).toBeInTheDocument()
    expect(screen.getAllByText('Operativo')).toHaveLength(3)
  })

  it('muestra una alerta cuando la API no responde', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    renderWithQueryClient(<HealthPanel />)

    expect(await screen.findByText('No se pudo consultar la API')).toBeInTheDocument()
    expect(screen.getByText(/Verificá que el backend esté corriendo/)).toBeInTheDocument()
  })
})
