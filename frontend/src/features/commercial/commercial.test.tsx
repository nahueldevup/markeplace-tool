import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, readJsonBody, stubApi } from '../../test/apiMock'
import { groupFixture, productFixture, sellerFixture, stockFixture } from '../../test/fixtures'
import { renderAppAt } from '../../test/render'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Vendedores y grupos', () => {
  it('lista vendedores y grupos con sus integrantes', async () => {
    stubApi({
      'GET /api/v1/sellers': () => jsonResponse([sellerFixture]),
      'GET /api/v1/seller-groups': () => jsonResponse([groupFixture]),
    })

    renderAppAt('/vendedores')

    expect(
      await screen.findByRole('heading', {
        name: 'Vendedores y grupos',
        level: 2,
      }),
    ).toBeInTheDocument()
    const sellerLink = await screen.findByRole('link', { name: 'Ana Pérez' })
    expect(sellerLink).toHaveAttribute('href', '/vendedores/2')
    expect(screen.getAllByText('Ana Pérez').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByRole('heading', { name: 'Zona norte' })).toBeInTheDocument()
    expect(screen.getByText('Cobertura norte')).toBeInTheDocument()
    expect(screen.getByText('3 unidades')).toBeInTheDocument()
    expect(screen.getAllByText('Zona norte').length).toBeGreaterThanOrEqual(2)
  })

  it('crea un vendedor con membresía de grupo desde el modal', async () => {
    const user = userEvent.setup()
    let postedBody: unknown
    let sellers: (typeof sellerFixture)[] = []
    stubApi({
      'GET /api/v1/sellers': () => jsonResponse(sellers),
      'GET /api/v1/seller-groups': () => jsonResponse([groupFixture]),
      'POST /api/v1/sellers': async (request) => {
        postedBody = await readJsonBody(request)
        sellers = [sellerFixture]
        return jsonResponse(sellerFixture, 201)
      },
    })

    renderAppAt('/vendedores')
    await screen.findByText(/No hay vendedores activos cargados/)
    await user.click(screen.getByRole('button', { name: 'Nuevo vendedor' }))

    expect(await screen.findByRole('heading', { name: 'Nuevo vendedor' })).toBeInTheDocument()

    await user.type(screen.getByLabelText(/^Nombre o razón social/), 'Ana Pérez')
    await user.type(screen.getByLabelText('Email'), 'ana@example.com')
    await user.click(screen.getByLabelText(/Zona norte/))
    await user.type(screen.getByLabelText(/Motivo del cambio/), 'Alta de vendedor')
    await user.click(screen.getByRole('button', { name: 'Guardar vendedor' }))

    await waitFor(() => expect(postedBody).toBeDefined())
    expect(postedBody).toMatchObject({
      name: 'Ana Pérez',
      contact_name: null,
      phone: null,
      email: 'ana@example.com',
      notes: null,
      group_ids: [3],
      reason: 'Alta de vendedor',
    })
    expect(await screen.findByRole('link', { name: 'Ana Pérez' })).toBeInTheDocument()
  })

  it('muestra la ficha del vendedor con ubicaciones', async () => {
    stubApi({
      'GET /api/v1/sellers/2': () => jsonResponse(sellerFixture),
      'GET /api/v1/seller-groups': () => jsonResponse([groupFixture]),
    })

    renderAppAt('/vendedores/2')

    expect(await screen.findByRole('heading', { name: 'Ana Pérez', level: 2 })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Depósito central' })).toBeInTheDocument()
    expect(
      screen.getByText('Av. Siempre Viva 742, Rosario, Santa Fe, Argentina, 2000'),
    ).toBeInTheDocument()
    expect(screen.getByText('Retiro con cita')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver bitácora' })).toHaveAttribute('href', '/bitacora')
    expect(screen.getByRole('button', { name: 'Agregar ubicación' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Archivar vendedor' })).toBeInTheDocument()
  })
})

describe('Stock', () => {
  it('lista registros de stock y permite confirmar disponibilidad', async () => {
    const user = userEvent.setup()
    let putBody: unknown
    stubApi({
      'GET /api/v1/sellers': () => jsonResponse([sellerFixture]),
      'GET /api/v1/products': () => jsonResponse([productFixture]),
      'GET /api/v1/stock': () => jsonResponse([stockFixture]),
      'PUT /api/v1/stock': async (request) => {
        putBody = await readJsonBody(request)
        return jsonResponse({ ...stockFixture, quantity: 7 })
      },
    })

    renderAppAt('/stock')

    expect(
      await screen.findByRole('heading', {
        name: 'Stock confirmado',
        level: 2,
      }),
    ).toBeInTheDocument()
    expect(await screen.findByText('CAM-M')).toBeInTheDocument()
    expect(screen.getByText('Confirmado')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText(/^Vendedor/), '2')
    const variantSelect = screen.getByLabelText(/^Variante/)
    await user.selectOptions(
      variantSelect,
      screen.getByRole('option', { name: /Campera térmica · CAM-M/ }),
    )
    await user.type(screen.getByLabelText(/Cantidad física/), '7')
    await user.type(screen.getByLabelText(/^Motivo/), 'Conteo físico')
    await user.click(screen.getByRole('button', { name: 'Confirmar stock' }))

    await waitFor(() => expect(putBody).toBeDefined())
    expect(putBody).toEqual({
      seller_id: 2,
      variant_id: 11,
      quantity: 7,
      reason: 'Conteo físico',
    })
    expect(await screen.findByText(/Ana Pérez: 7 unidades confirmadas/)).toBeInTheDocument()
  })

  it('exige completar los campos antes de confirmar stock', async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi({
      'GET /api/v1/sellers': () => jsonResponse([sellerFixture]),
      'GET /api/v1/products': () => jsonResponse([productFixture]),
      'GET /api/v1/stock': () => jsonResponse([stockFixture]),
    })

    renderAppAt('/stock')
    await screen.findByText('CAM-M')

    await user.click(screen.getByRole('button', { name: 'Confirmar stock' }))

    expect(await screen.findByText('Seleccioná un vendedor')).toBeInTheDocument()
    expect(screen.getByText('Seleccioná una variante')).toBeInTheDocument()
    expect(screen.getByText('Ingresá una cantidad entera')).toBeInTheDocument()
    expect(
      screen.getByText('El motivo es obligatorio y queda registrado en la bitácora'),
    ).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'PUT' }))
  })
})
