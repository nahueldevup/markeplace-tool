import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ImageAssetRead } from '../../lib/api/types'
import { jsonResponse, readJsonBody, stubApi } from '../../test/apiMock'
import {
  archivedImageFixture,
  imageDetailFixture,
  imageFixture,
  warningImageFixture,
} from '../../test/fixtures'
import { renderAppAt } from '../../test/render'

class FakeXMLHttpRequest {
  static instances: FakeXMLHttpRequest[] = []

  method = ''
  url = ''
  status = 0
  responseText = ''
  body: FormData | null = null
  upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null

  constructor() {
    FakeXMLHttpRequest.instances.push(this)
  }

  open(method: string, url: string) {
    this.method = method
    this.url = url
  }

  send(body: FormData) {
    this.body = body
  }

  emitProgress(loaded: number, total: number) {
    this.upload.onprogress?.({
      lengthComputable: true,
      loaded,
      total,
    } as ProgressEvent)
  }

  respond(status: number, payload: unknown) {
    this.status = status
    this.responseText = JSON.stringify(payload)
    this.onload?.()
  }

  failNetwork() {
    this.onerror?.()
  }
}

afterEach(() => {
  FakeXMLHttpRequest.instances = []
  vi.unstubAllGlobals()
})

describe('Biblioteca de imágenes', () => {
  it('lista imágenes con miniaturas, metadatos verificados, advertencias y filtros', async () => {
    const user = userEvent.setup()
    const requestedSearches: string[] = []
    const allImages: ImageAssetRead[] = [warningImageFixture, imageFixture, archivedImageFixture]
    stubApi({
      'GET /api/v1/images': (_request, url) => {
        requestedSearches.push(url.search)
        const includeInactive = url.searchParams.get('include_inactive') === 'true'
        const onlyWarnings = url.searchParams.get('only_warnings') === 'true'
        return jsonResponse(
          allImages.filter(
            (image) =>
              (includeInactive || image.is_active) && (!onlyWarnings || image.has_warnings),
          ),
        )
      },
    })

    renderAppAt('/imagenes')

    expect(
      await screen.findByRole('heading', { name: 'Biblioteca de imágenes', level: 2 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Imágenes' })).toHaveAttribute('href', '/imagenes')
    expect(await screen.findByText('campera-frente.jpg')).toBeInTheDocument()
    expect(screen.getByText('campera-repetida.jpg')).toBeInTheDocument()
    expect(screen.queryByText('campera-vieja.jpg')).not.toBeInTheDocument()

    expect(screen.getByAltText('Miniatura de campera-frente.jpg')).toHaveAttribute(
      'src',
      '/api/v1/images/14/file/thumbnail',
    )
    expect(screen.getAllByText(/Metadatos limpios · ExifTool 13\.25/)).toHaveLength(2)
    expect(screen.getAllByText('Orientación corregida (EXIF 6)')).toHaveLength(2)
    expect(screen.getByText('Duplicados · Similitud visual')).toBeInTheDocument()
    expect(
      screen.getByText(/Similar visualmente a la imagen #14 \(campera-frente.jpg/),
    ).toBeInTheDocument()
    expect(screen.getByText('Calidad · Baja resolución')).toBeInTheDocument()
    expect(screen.getByText(/2 imágenes en la biblioteca/)).toBeInTheDocument()

    await user.click(screen.getByLabelText('Solo con advertencias'))
    await waitFor(() => expect(requestedSearches.at(-1)).toContain('only_warnings=true'))
    await waitFor(() => expect(screen.queryByText('campera-frente.jpg')).not.toBeInTheDocument())
    expect(screen.getByText('campera-repetida.jpg')).toBeInTheDocument()

    await user.click(screen.getByLabelText('Solo con advertencias'))
    await waitFor(() => expect(requestedSearches.at(-1)).not.toContain('only_warnings=true'))
    expect(await screen.findByText('campera-frente.jpg')).toBeInTheDocument()

    await user.click(screen.getByLabelText('Mostrar archivadas'))
    await waitFor(() => expect(requestedSearches.at(-1)).toContain('include_inactive=true'))
    expect(await screen.findByText('campera-vieja.jpg')).toBeInTheDocument()
    expect(screen.getByText('Archivada')).toBeInTheDocument()
    expect(screen.getByText(/3 imágenes con los filtros seleccionados/)).toBeInTheDocument()
  })

  it('carga múltiples imágenes con progreso individual y muestra éxitos y errores', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('XMLHttpRequest', FakeXMLHttpRequest)
    let images: ImageAssetRead[] = []
    stubApi({
      'GET /api/v1/images': () => jsonResponse(images),
    })
    const uploadedDetail = {
      ...imageDetailFixture,
      id: 20,
      original_filename: 'foto-a.jpg',
      has_warnings: true,
      warnings: warningImageFixture.warnings,
    }
    const uploadedRead: ImageAssetRead = {
      ...imageFixture,
      id: 20,
      original_filename: 'foto-a.jpg',
      has_warnings: true,
      warnings: warningImageFixture.warnings,
    }

    renderAppAt('/imagenes')
    expect(await screen.findByText(/Todavía no hay imágenes en la biblioteca/)).toBeInTheDocument()

    await user.type(screen.getByLabelText('Motivo de carga (opcional)'), 'Lote de verano')
    const fileA = new File([new Uint8Array([1, 2, 3])], 'foto-a.jpg', { type: 'image/jpeg' })
    const fileB = new File([new Uint8Array([4, 5])], 'foto-b.jpg', { type: 'image/jpeg' })
    await user.upload(screen.getByLabelText('Archivos de imagen'), [fileA, fileB])

    await waitFor(() => expect(FakeXMLHttpRequest.instances).toHaveLength(1))
    const [requestA] = FakeXMLHttpRequest.instances
    expect(requestA.method).toBe('POST')
    expect(requestA.url).toBe('/api/v1/images?reason=Lote%20de%20verano')
    const bodyA = requestA.body as FormData
    expect((bodyA.get('file') as File).name).toBe('foto-a.jpg')

    expect(screen.getByText('foto-a.jpg')).toBeInTheDocument()
    expect(screen.getByText('foto-b.jpg')).toBeInTheDocument()
    expect(screen.getByText('En cola')).toBeInTheDocument()
    expect(screen.getAllByRole('progressbar')).toHaveLength(2)

    act(() => {
      requestA.emitProgress(40, 100)
    })
    expect(screen.getByRole('progressbar', { name: /Progreso de foto-a\.jpg/ })).toHaveAttribute(
      'aria-valuenow',
      '40',
    )

    images = [uploadedRead]
    await act(async () => {
      requestA.respond(201, uploadedDetail)
    })
    await waitFor(() => expect(screen.getByText('Procesada')).toBeInTheDocument())
    expect(screen.getByText(/Original conservado y copia limpia verificada/)).toBeInTheDocument()
    expect(await screen.findByText(/Duplicados: Similar visualmente/)).toBeInTheDocument()
    expect(await screen.findByAltText('Miniatura de foto-a.jpg')).toBeInTheDocument()

    await waitFor(() => expect(FakeXMLHttpRequest.instances).toHaveLength(2))
    const requestB = FakeXMLHttpRequest.instances[1]
    const bodyB = requestB.body as FormData
    expect((bodyB.get('file') as File).name).toBe('foto-b.jpg')

    await act(async () => {
      requestB.respond(422, {
        detail: 'El archivo no es una imagen válida o el formato no está soportado',
        code: 'validation_error',
      })
    })
    expect(
      await screen.findByText('El archivo no es una imagen válida o el formato no está soportado'),
    ).toBeInTheDocument()
    expect(screen.getByText('Error')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Limpiar lista' }))
    expect(screen.queryByText('Cargas de esta sesión')).not.toBeInTheDocument()
  })

  it('muestra el detalle comparativo con calidad y reporte ExifTool verificable', async () => {
    const user = userEvent.setup()
    const detail = {
      ...imageDetailFixture,
      ...warningImageFixture,
      id: 15,
      original_filename: 'campera-repetida.jpg',
    }
    const requestedPaths: string[] = []
    stubApi({
      'GET /api/v1/images': () => jsonResponse([warningImageFixture]),
      'GET /api/v1/images/15': (_request, url) => {
        requestedPaths.push(url.pathname)
        return jsonResponse(detail)
      },
    })

    renderAppAt('/imagenes')
    await screen.findByText('campera-repetida.jpg')
    await user.click(screen.getByRole('button', { name: 'Ver detalle' }))

    expect(await screen.findByText('Limpieza verificada con ExifTool 13.25')).toBeInTheDocument()
    expect(requestedPaths).toContain('/api/v1/images/15')
    expect(screen.getByAltText('Original de campera-repetida.jpg')).toHaveAttribute(
      'src',
      '/api/v1/images/15/file/original',
    )
    expect(screen.getByAltText('Copia procesada de campera-repetida.jpg')).toHaveAttribute(
      'src',
      '/api/v1/images/15/file/processed',
    )
    expect(screen.getByRole('link', { name: 'Abrir original' })).toHaveAttribute(
      'href',
      '/api/v1/images/15/file/original',
    )
    expect(screen.getByRole('link', { name: 'Abrir copia procesada' })).toHaveAttribute(
      'href',
      '/api/v1/images/15/file/processed',
    )
    expect(screen.getByText('Advertencias detectadas (2)')).toBeInTheDocument()
    expect(screen.getByText(/Adecuada · lado menor 900 px · 1\.08 MP/)).toBeInTheDocument()
    expect(screen.getByText(/Nítida · índice 22\.2/)).toBeInTheDocument()
    expect(screen.getByText(/Equilibrada · promedio 180\.7 de 255/)).toBeInTheDocument()
    expect(screen.getByText('Sí, mismo SHA-256 que al recibir')).toBeInTheDocument()
    expect(screen.getByText(/Campos eliminados de la copia \(4\)/)).toBeInTheDocument()
    expect(screen.getByText('IFD0:Model')).toBeInTheDocument()
    expect(screen.getByText('GPS:GPSLongitude')).toBeInTheDocument()
    expect(screen.getAllByText('GPS:GPSLatitude').length).toBeGreaterThanOrEqual(2)
    expect(
      await screen.findByText(
        /La detección de duplicados y similitud visual se calcula sobre el original/,
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    await waitFor(() =>
      expect(screen.queryByText('Limpieza verificada con ExifTool 13.25')).not.toBeInTheDocument(),
    )
  })

  it('archiva y reactiva una imagen con motivo auditado', async () => {
    const user = userEvent.setup()
    let images: ImageAssetRead[] = [imageFixture]
    const stateBodies: unknown[] = []
    stubApi({
      'GET /api/v1/images': (_request, url) => {
        const includeInactive = url.searchParams.get('include_inactive') === 'true'
        return jsonResponse(images.filter((image) => includeInactive || image.is_active))
      },
      'POST /api/v1/images/14/archive': async (request) => {
        stateBodies.push(await readJsonBody(request))
        images = [{ ...imageFixture, is_active: false }]
        return jsonResponse(images[0])
      },
      'POST /api/v1/images/14/reactivate': async (request) => {
        stateBodies.push(await readJsonBody(request))
        images = [imageFixture]
        return jsonResponse(images[0])
      },
    })

    renderAppAt('/imagenes')
    await screen.findByText('campera-frente.jpg')
    expect(screen.getByText('Activa')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Archivar' }))
    expect(await screen.findByRole('heading', { name: 'Archivar imagen' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Motivo (opcional)'), 'Reemplazada por otra foto')
    await user.click(screen.getByRole('button', { name: 'Archivar imagen' }))

    await waitFor(() => expect(stateBodies).toEqual([{ reason: 'Reemplazada por otra foto' }]))
    expect(await screen.findByText(/Todavía no hay imágenes en la biblioteca/)).toBeInTheDocument()

    await user.click(screen.getByLabelText('Mostrar archivadas'))
    expect(await screen.findByText('campera-frente.jpg')).toBeInTheDocument()
    expect(screen.getByText('Archivada')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reactivar' }))
    expect(await screen.findByRole('heading', { name: 'Reactivar imagen' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reactivar imagen' }))

    await waitFor(() => expect(stateBodies).toHaveLength(2))
    expect(stateBodies[1]).toEqual({ reason: null })
    expect(await screen.findByText('Activa')).toBeInTheDocument()
  })

  it('muestra el error de red al subir una imagen', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('XMLHttpRequest', FakeXMLHttpRequest)
    stubApi({
      'GET /api/v1/images': () => jsonResponse([]),
    })

    renderAppAt('/imagenes')
    await screen.findByText(/Todavía no hay imágenes en la biblioteca/)
    const file = new File([new Uint8Array([1])], 'foto.jpg', { type: 'image/jpeg' })
    await user.upload(screen.getByLabelText('Archivos de imagen'), file)
    await waitFor(() => expect(FakeXMLHttpRequest.instances).toHaveLength(1))
    await act(async () => {
      FakeXMLHttpRequest.instances[0].failNetwork()
    })
    expect(
      await screen.findByText(
        'No se pudo conectar con la API. Verificá que el backend esté corriendo.',
      ),
    ).toBeInTheDocument()
  })
})
