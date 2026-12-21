import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, readJsonBody, stubApi } from '../../test/apiMock'
import { categoryFixture, productFixture } from '../../test/fixtures'
import { renderAppAt } from '../../test/render'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Catálogo', () => {
  it('muestra categorías con atributos dinámicos y productos', async () => {
    stubApi({
      'GET /api/v1/categories': () => jsonResponse([categoryFixture]),
      'GET /api/v1/products': () => jsonResponse([productFixture]),
    })

    renderAppAt('/catalogo')

    expect(await screen.findByRole('heading', { name: 'Catálogo', level: 2 })).toBeInTheDocument()
    expect((await screen.findAllByText('Indumentaria')).length).toBeGreaterThan(0)
    expect(screen.getByText('Prendas de vestir')).toBeInTheDocument()
    expect(screen.getByText('Talle')).toBeInTheDocument()

    const productLink = await screen.findByRole('link', {
      name: 'Campera térmica',
    })
    expect(productLink).toHaveAttribute('href', '/catalogo/productos/5')
    expect(screen.getByText('Marca X')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('crea una categoría con atributos dinámicos desde el modal', async () => {
    const user = userEvent.setup()
    let postedBody: unknown
    const fetchMock = stubApi({
      'GET /api/v1/categories': () => jsonResponse([categoryFixture]),
      'GET /api/v1/products': () => jsonResponse([productFixture]),
      'POST /api/v1/categories': async (request) => {
        postedBody = await readJsonBody(request)
        return jsonResponse({ ...categoryFixture, id: 8, name: 'Calzado' }, 201)
      },
    })

    renderAppAt('/catalogo')

    await screen.findAllByText('Indumentaria')
    await user.click(screen.getByRole('button', { name: 'Nueva categoría' }))

    expect(await screen.findByRole('heading', { name: 'Nueva categoría' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Nombre'), 'Calzado')
    await user.click(screen.getByRole('button', { name: 'Agregar atributo' }))
    await user.type(screen.getByLabelText('Clave'), 'numero')
    await user.type(screen.getByLabelText('Etiqueta visible'), 'Número')
    await user.selectOptions(screen.getByLabelText(/^Tipo/), 'select')
    await user.type(screen.getByLabelText('Opciones (separadas por coma)'), '36, 37, 38')
    await user.type(screen.getByLabelText('Motivo del cambio (opcional)'), 'Alta de categoría')
    await user.click(screen.getByRole('button', { name: 'Guardar categoría' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await waitFor(() => expect(postedBody).toBeDefined())
    expect(postedBody).toMatchObject({
      name: 'Calzado',
      description: null,
      reason: 'Alta de categoría',
      attributes: [
        {
          key: 'numero',
          label: 'Número',
          type: 'select',
          required: false,
          options: ['36', '37', '38'],
        },
      ],
    })
  })

  it('crea un producto y navega a su detalle para agregar variantes', async () => {
    const user = userEvent.setup()
    let postedBody: unknown
    const createdProduct = { ...productFixture, id: 5, name: 'Producto nuevo', variants: [] }
    stubApi({
      'GET /api/v1/categories': () => jsonResponse([categoryFixture]),
      'GET /api/v1/products': () => jsonResponse([]),
      'POST /api/v1/products': async (request) => {
        postedBody = await readJsonBody(request)
        return jsonResponse(createdProduct, 201)
      },
      'GET /api/v1/products/5': () => jsonResponse(createdProduct),
    })

    renderAppAt('/catalogo')
    await screen.findAllByText('Indumentaria')
    await user.click(screen.getByRole('button', { name: 'Nuevo producto' }))

    expect(await screen.findByRole('heading', { name: 'Nuevo producto' })).toBeInTheDocument()

    await user.type(screen.getByLabelText(/^Nombre del producto/), 'Producto nuevo')
    await user.type(screen.getByLabelText('Marca'), 'Marca nueva')
    await user.click(screen.getByRole('button', { name: 'Guardar producto' }))

    await waitFor(() => expect(postedBody).toBeDefined())
    expect(postedBody).toMatchObject({
      category_id: 1,
      name: 'Producto nuevo',
      brand: 'Marca nueva',
      description: null,
      notes: null,
    })
    expect(
      await screen.findByRole('heading', { name: 'Producto nuevo', level: 2 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Volver al catálogo' })).toHaveAttribute(
      'href',
      '/catalogo',
    )
  })

  it('muestra el detalle del producto con variantes y stock por vendedor', async () => {
    stubApi({
      'GET /api/v1/products/5': () => jsonResponse(productFixture),
      'GET /api/v1/categories': () => jsonResponse([categoryFixture]),
    })

    renderAppAt('/catalogo/productos/5')

    expect(
      await screen.findByRole('heading', { name: 'Campera térmica', level: 2 }),
    ).toBeInTheDocument()
    expect(await screen.findByText('CAM-M')).toBeInTheDocument()
    expect(screen.getByText('Talle: M')).toBeInTheDocument()
    expect(screen.getByText(/\$.*25\.999,90/)).toBeInTheDocument()
    expect(screen.getByText('3 unidades')).toBeInTheDocument()
    expect(screen.getByText('Ana Pérez: 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Archivar producto' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agregar variante' })).toBeEnabled()
  })

  it('muestra una alerta cuando el producto no existe', async () => {
    stubApi({
      'GET /api/v1/products/999': () =>
        jsonResponse({ detail: 'Producto no encontrado', code: 'not_found' }, 404),
      'GET /api/v1/categories': () => jsonResponse([]),
    })

    renderAppAt('/catalogo/productos/999')

    expect(await screen.findByText('No se pudo cargar el producto')).toBeInTheDocument()
    expect(await screen.findByText('Producto no encontrado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Volver al catálogo' })).toHaveAttribute(
      'href',
      '/catalogo',
    )
  })
})
