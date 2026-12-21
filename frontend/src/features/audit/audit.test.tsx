import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, stubApi } from '../../test/apiMock'
import { changeFixture, eventFixture, overviewFixture } from '../../test/fixtures'
import { renderAppAt } from '../../test/render'

const healthFixture = {
  status: 'ok',
  service: 'Kova Manager API',
  version: '0.1.0',
  database: { status: 'ok', detail: 'PostgreSQL operativa' },
  exiftool: { status: 'ok', detail: 'ExifTool 13.5' },
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Inicio', () => {
  it('muestra el resumen comercial y advierte variantes sin stock', async () => {
    stubApi({
      'GET /api/v1/overview': () => jsonResponse(overviewFixture),
      'GET /api/v1/health': () => jsonResponse(healthFixture),
    })

    renderAppAt('/')

    expect(
      await screen.findByRole('heading', {
        name: 'Resumen comercial',
        level: 2,
      }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Variantes sin disponibilidad confirmada')).toBeInTheDocument()
    expect(screen.getByText(/2 variantes activas no tienen stock confirmado/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir al catálogo' })).toHaveAttribute(
      'href',
      '/catalogo',
    )
    expect(screen.getByRole('link', { name: 'Ir a vendedores' })).toHaveAttribute(
      'href',
      '/vendedores',
    )
    expect(screen.getByRole('link', { name: 'Ir al stock' })).toHaveAttribute('href', '/stock')
    expect(screen.getByRole('link', { name: 'Ir a imágenes' })).toHaveAttribute('href', '/imagenes')
    expect(screen.getByText('Biblioteca de imágenes')).toBeInTheDocument()
    expect(await screen.findByText(/ExifTool 13\.5/)).toBeInTheDocument()
  })
})

describe('Bitácora', () => {
  it('muestra cambios, eventos y permite cambiar de pestaña', async () => {
    const user = userEvent.setup()
    stubApi({
      'GET /api/v1/audit/changes': () => jsonResponse({ items: [changeFixture], total: 1 }),
      'GET /api/v1/audit/events': () => jsonResponse({ items: [eventFixture], total: 1 }),
    })

    renderAppAt('/bitacora')

    expect(await screen.findByRole('heading', { name: 'Bitácora', level: 2 })).toBeInTheDocument()
    expect(await screen.findByText('Alta de producto')).toBeInTheDocument()
    expect(screen.getByText('Operador de prueba')).toBeInTheDocument()
    expect(screen.getByText('nombre')).toBeInTheDocument()
    expect(screen.getByText('Campera térmica', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('Mostrando 1–1 de 1 registro')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Eventos' }))

    expect(await screen.findByText('Producto creado')).toBeInTheDocument()
    expect(screen.getByText('product.created')).toBeInTheDocument()
    expect(screen.getByText('nombre: Campera térmica · categoría: 1')).toBeInTheDocument()
  })
})
