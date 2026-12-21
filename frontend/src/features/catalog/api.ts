import { api } from '../../lib/api/client'
import { unwrap } from '../../lib/api/errors'
import type {
  CategoryCreate,
  CategoryRead,
  CategoryUpdate,
  ProductCreate,
  ProductRead,
  ProductUpdate,
  VariantCreate,
  VariantRead,
  VariantUpdate,
} from '../../lib/api/types'

export type ProductFilters = {
  categoryId?: number
  search?: string
  includeInactive?: boolean
}

export function listCategories(): Promise<CategoryRead[]> {
  return unwrap(api.GET('/api/v1/categories'), 'No se pudieron cargar las categorías')
}

export function createCategory(payload: CategoryCreate): Promise<CategoryRead> {
  return unwrap(api.POST('/api/v1/categories', { body: payload }), 'No se pudo crear la categoría')
}

export function updateCategory(categoryId: number, payload: CategoryUpdate): Promise<CategoryRead> {
  return unwrap(
    api.PATCH('/api/v1/categories/{category_id}', {
      params: { path: { category_id: categoryId } },
      body: payload,
    }),
    'No se pudo actualizar la categoría',
  )
}

export function listProducts(filters: ProductFilters = {}): Promise<ProductRead[]> {
  const query: {
    category_id?: number
    search?: string
    include_inactive?: boolean
  } = {}
  if (filters.categoryId) {
    query.category_id = filters.categoryId
  }
  if (filters.search?.trim()) {
    query.search = filters.search.trim()
  }
  if (filters.includeInactive) {
    query.include_inactive = true
  }
  return unwrap(
    api.GET('/api/v1/products', { params: { query } }),
    'No se pudieron cargar los productos',
  )
}

export function getProduct(productId: number): Promise<ProductRead> {
  return unwrap(
    api.GET('/api/v1/products/{product_id}', {
      params: { path: { product_id: productId } },
    }),
    'No se pudo cargar el producto',
  )
}

export function createProduct(payload: ProductCreate): Promise<ProductRead> {
  return unwrap(api.POST('/api/v1/products', { body: payload }), 'No se pudo crear el producto')
}

export function updateProduct(productId: number, payload: ProductUpdate): Promise<ProductRead> {
  return unwrap(
    api.PATCH('/api/v1/products/{product_id}', {
      params: { path: { product_id: productId } },
      body: payload,
    }),
    'No se pudo actualizar el producto',
  )
}

export function archiveProduct(productId: number, reason?: string): Promise<ProductRead> {
  return unwrap(
    api.POST('/api/v1/products/{product_id}/archive', {
      params: { path: { product_id: productId } },
      body: { reason: reason ?? null },
    }),
    'No se pudo archivar el producto',
  )
}

export function reactivateProduct(productId: number, reason?: string): Promise<ProductRead> {
  return unwrap(
    api.POST('/api/v1/products/{product_id}/reactivate', {
      params: { path: { product_id: productId } },
      body: { reason: reason ?? null },
    }),
    'No se pudo reactivar el producto',
  )
}

export function createVariant(productId: number, payload: VariantCreate): Promise<VariantRead> {
  return unwrap(
    api.POST('/api/v1/products/{product_id}/variants', {
      params: { path: { product_id: productId } },
      body: payload,
    }),
    'No se pudo agregar la variante',
  )
}

export function updateVariant(variantId: number, payload: VariantUpdate): Promise<VariantRead> {
  return unwrap(
    api.PATCH('/api/v1/variants/{variant_id}', {
      params: { path: { variant_id: variantId } },
      body: payload,
    }),
    'No se pudo actualizar la variante',
  )
}
