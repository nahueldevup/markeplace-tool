import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { PublicationRead } from '../../lib/api/types'
import { jsonResponse, readJsonBody, stubApi } from '../../test/apiMock'
import {
  categoryFixture,
  groupFixture,
  imageFixture,
  productFixture,
  publicationFixture,
  sellerFixture,
} from '../../test/fixtures'
import { renderAppAt } from '../../test/render'

function baseHandlers(publications: PublicationRead[], issues: string[] = []) {
  return {
    'GET /api/v1/publications': () => jsonResponse(publications),
    'GET /api/v1/categories': () => jsonResponse([categoryFixture]),
    'GET /api/v1/products': () => jsonResponse([productFixture]),
    'GET /api/v1/sellers': () => jsonResponse([sellerFixture]),
    'GET /api/v1/seller-groups': () => jsonResponse([groupFixture]),
    'GET /api/v1/images': () => jsonResponse([imageFixture]),
    'GET /api/v1/publications/21/issues': () => jsonResponse(issues),
  }
}

describe('Nueva publicación', () => {
  it('lista publicaciones y abre el editor con las validaciones pendientes', async () => {
    const user = userEvent.setup()
    stubApi(
      baseHandlers(
        [publicationFixture],
        ['Seleccioná al menos un vendedor', 'La variante CAM-M no tiene disponibilidad'],
      ),
    )

    renderAppAt('/publicaciones')

    expect(
      await screen.findByRole('heading', { name: 'Publicaciones', level: 2 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Publicaciones' })).toHaveAttribute(
      'href',
      '/publicaciones',
    )
    expect(await screen.findByText('Campera térmica · lote verano')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Abrir' }))

    expect(await screen.findByRole('heading', { name: /Editando/ })).toBeInTheDocument()
    expect(await screen.findByText('Seleccioná al menos un vendedor')).toBeInTheDocument()
    expect(screen.getByText('La variante CAM-M no tiene disponibilidad')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pasar a revisión' })).toBeInTheDocument()
    // El kit manual solo aparece cuando la publicación está lista.
    expect(screen.queryByText('Kit de publicación manual')).not.toBeInTheDocument()
  })

  it('crea un borrador nuevo y lo deja seleccionado', async () => {
    const user = userEvent.setup()
    const publications: PublicationRead[] = []
    const created: PublicationRead = { ...publicationFixture, id: 22, name: 'Nueva campera' }
    let postedBody: unknown = null
    stubApi({
      ...baseHandlers(publications),
      'POST /api/v1/publications': async (request) => {
        postedBody = await readJsonBody(request)
        publications.push(created)
        return jsonResponse(created, 201)
      },
      'GET /api/v1/publications/22/issues': () => jsonResponse([]),
    })

    renderAppAt('/publicaciones')
    await screen.findByText(/Todavía no hay publicaciones/)

    await user.type(screen.getByLabelText(/Título inicial/), 'Nueva campera')
    await user.click(screen.getByRole('button', { name: 'Crear publicación' }))

    await waitFor(() =>
      expect(postedBody).toMatchObject({
        name: 'Nueva campera',
        reason: 'Alta desde la pantalla de publicaciones',
      }),
    )
    expect(await screen.findByText(/Editando “Nueva campera”/)).toBeInTheDocument()
  })

  it('guarda datos editados con producto, vendedores y etiquetas', async () => {
    const user = userEvent.setup()
    let publication: PublicationRead = {
      ...publicationFixture,
      seller_ids: [],
      tags: [],
    }
    let patchedBody: Record<string, unknown> | null = null
    stubApi({
      ...baseHandlers([publication]),
      'GET /api/v1/publications': () => jsonResponse([publication]),
      'PATCH /api/v1/publications/21': async (request) => {
        patchedBody = (await readJsonBody(request)) as Record<string, unknown>
        publication = {
          ...publication,
          name: String(patchedBody.name),
          tags: patchedBody.tags as string[],
          seller_ids: patchedBody.seller_ids as number[],
          product_id: patchedBody.product_id as number,
          category_id: categoryFixture.id,
        }
        return jsonResponse(publication)
      },
      'GET /api/v1/publications/21/issues': () => jsonResponse([]),
    })

    renderAppAt('/publicaciones')
    await screen.findByText('Campera térmica · lote verano')
    await user.click(screen.getByRole('button', { name: 'Abrir' }))

    await user.selectOptions(await screen.findByLabelText('Producto del catálogo'), '5')
    await user.click(screen.getByLabelText(/Ana Pérez/))
    await user.type(screen.getByLabelText('Etiquetas (separadas por coma)'), ', oferta')
    await user.click(screen.getByRole('button', { name: 'Guardar datos' }))

    await waitFor(() =>
      expect(patchedBody).toMatchObject({
        product_id: 5,
        seller_ids: [2],
        tags: ['oferta'],
        reason: 'Edición desde la pantalla de publicación',
      }),
    )
  })

  it('marca lista para publicar y muestra el kit manual con copia por campo', async () => {
    const user = userEvent.setup()
    let publication: PublicationRead = {
      ...publicationFixture,
      status: 'en_revision',
    }
    let postedStatus: Record<string, unknown> | null = null
    stubApi({
      ...baseHandlers([publication]),
      'GET /api/v1/publications': () => jsonResponse([publication]),
      'GET /api/v1/publications/21/issues': () => jsonResponse([]),
      'POST /api/v1/publications/21/status': async (request) => {
        postedStatus = (await readJsonBody(request)) as Record<string, unknown>
        publication = { ...publication, status: 'lista_para_publicar' }
        return jsonResponse(publication)
      },
    })

    renderAppAt('/publicaciones')
    await screen.findByText('Campera térmica · lote verano')
    await user.click(screen.getByRole('button', { name: 'Abrir' }))

    const readyButton = await screen.findByRole('button', { name: 'Marcar lista para publicar' })
    expect(readyButton).toBeEnabled()
    await user.click(readyButton)

    await waitFor(() => expect(postedStatus).toMatchObject({ status: 'lista_para_publicar' }))
    expect(await screen.findByText('Kit de publicación manual')).toBeInTheDocument()
    expect(screen.getByText('Vista previa para publicar manualmente')).toBeInTheDocument()
    expect(screen.getByText('Checklist de publicación manual')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Copiar' }).length).toBeGreaterThan(0)
    expect(screen.getByText(/El registro posterior de fecha, enlace y estado/)).toBeInTheDocument()
  })
})
