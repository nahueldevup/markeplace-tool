import { api } from '../../lib/api/client'
import { unwrap } from '../../lib/api/errors'
import type {
  LocationCreate,
  LocationRead,
  LocationUpdate,
  SellerCreate,
  SellerGroupCreate,
  SellerGroupRead,
  SellerGroupUpdate,
  SellerRead,
  SellerUpdate,
  StockRead,
  StockUpsertRequest,
} from '../../lib/api/types'

export function listSellers(includeInactive = false): Promise<SellerRead[]> {
  return unwrap(
    api.GET('/api/v1/sellers', {
      params: { query: includeInactive ? { include_inactive: true } : {} },
    }),
    'No se pudieron cargar los vendedores',
  )
}

export function getSeller(sellerId: number): Promise<SellerRead> {
  return unwrap(
    api.GET('/api/v1/sellers/{seller_id}', {
      params: { path: { seller_id: sellerId } },
    }),
    'No se pudo cargar el vendedor',
  )
}

export function createSeller(payload: SellerCreate): Promise<SellerRead> {
  return unwrap(api.POST('/api/v1/sellers', { body: payload }), 'No se pudo crear el vendedor')
}

export function updateSeller(sellerId: number, payload: SellerUpdate): Promise<SellerRead> {
  return unwrap(
    api.PATCH('/api/v1/sellers/{seller_id}', {
      params: { path: { seller_id: sellerId } },
      body: payload,
    }),
    'No se pudo actualizar el vendedor',
  )
}

export function archiveSeller(sellerId: number, reason?: string): Promise<SellerRead> {
  return unwrap(
    api.POST('/api/v1/sellers/{seller_id}/archive', {
      params: { path: { seller_id: sellerId } },
      body: { reason: reason ?? null },
    }),
    'No se pudo archivar el vendedor',
  )
}

export function reactivateSeller(sellerId: number, reason?: string): Promise<SellerRead> {
  return unwrap(
    api.POST('/api/v1/sellers/{seller_id}/reactivate', {
      params: { path: { seller_id: sellerId } },
      body: { reason: reason ?? null },
    }),
    'No se pudo reactivar el vendedor',
  )
}

export function createLocation(sellerId: number, payload: LocationCreate): Promise<LocationRead> {
  return unwrap(
    api.POST('/api/v1/sellers/{seller_id}/locations', {
      params: { path: { seller_id: sellerId } },
      body: payload,
    }),
    'No se pudo agregar la ubicación',
  )
}

export function updateLocation(locationId: number, payload: LocationUpdate): Promise<LocationRead> {
  return unwrap(
    api.PATCH('/api/v1/locations/{location_id}', {
      params: { path: { location_id: locationId } },
      body: payload,
    }),
    'No se pudo actualizar la ubicación',
  )
}

export function listGroups(): Promise<SellerGroupRead[]> {
  return unwrap(api.GET('/api/v1/seller-groups'), 'No se pudieron cargar los grupos')
}

export function createGroup(payload: SellerGroupCreate): Promise<SellerGroupRead> {
  return unwrap(api.POST('/api/v1/seller-groups', { body: payload }), 'No se pudo crear el grupo')
}

export function updateGroup(groupId: number, payload: SellerGroupUpdate): Promise<SellerGroupRead> {
  return unwrap(
    api.PATCH('/api/v1/seller-groups/{group_id}', {
      params: { path: { group_id: groupId } },
      body: payload,
    }),
    'No se pudo actualizar el grupo',
  )
}

export function listStock(sellerId?: number): Promise<StockRead[]> {
  return unwrap(
    api.GET('/api/v1/stock', {
      params: { query: sellerId ? { seller_id: sellerId } : {} },
    }),
    'No se pudo cargar el stock',
  )
}

export function upsertStock(payload: StockUpsertRequest): Promise<StockRead> {
  return unwrap(api.PUT('/api/v1/stock', { body: payload }), 'No se pudo confirmar el stock')
}
