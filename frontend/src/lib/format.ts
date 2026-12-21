const dateTimeFormatter = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
})

const numberFormatter = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return '—'
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return dateTimeFormatter.format(parsed)
}

export function formatPrice(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return 'Sin precio'
  }
  const numeric = typeof value === 'number' ? value : Number(value)
  if (Number.isNaN(numeric)) {
    return String(value)
  }
  return `$ ${numberFormatter.format(numeric)}`
}

export function formatAttributeValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '—'
  }
  if (typeof value === 'boolean') {
    return value ? 'Sí' : 'No'
  }
  if (typeof value === 'object') {
    return JSON.stringify(value)
  }
  return String(value)
}

export function formatAttributes(attributes: Record<string, unknown>): string {
  const entries = Object.entries(attributes)
  if (entries.length === 0) {
    return 'Sin atributos'
  }
  return entries.map(([key, value]) => `${key}: ${formatAttributeValue(value)}`).join(' · ')
}

export function formatAttributesWithLabels(
  attributes: Record<string, unknown>,
  definitions: Array<{ key: string; label: string }>,
): string {
  const entries = Object.entries(attributes)
  if (entries.length === 0) {
    return 'Sin atributos'
  }
  const labels = new Map(definitions.map((definition) => [definition.key, definition.label]))
  return entries
    .map(([key, value]) => `${labels.get(key) ?? key}: ${formatAttributeValue(value)}`)
    .join(' · ')
}

const ENTITY_TYPE_LABELS: Record<string, string> = {
  category: 'Categoría',
  product: 'Producto',
  product_variant: 'Variante',
  seller: 'Vendedor',
  seller_group: 'Grupo de vendedores',
  location: 'Ubicación',
  seller_stock: 'Stock',
  image_asset: 'Imagen',
  publication: 'Publicación',
  publication_version: 'Versión de publicación',
}

export function entityTypeLabel(entityType: string): string {
  return ENTITY_TYPE_LABELS[entityType] ?? entityType
}

const FIELD_LABELS: Record<string, string> = {
  name: 'nombre',
  description: 'descripción',
  attributes: 'atributos',
  category_id: 'categoría',
  brand: 'marca',
  notes: 'notas',
  is_active: 'estado',
  product_id: 'producto',
  sku: 'SKU',
  price: 'precio',
  contact_name: 'contacto',
  phone: 'teléfono',
  email: 'email',
  group_ids: 'grupos',
  seller_ids: 'vendedores',
  label: 'etiqueta',
  address_line: 'dirección',
  city: 'ciudad',
  region: 'región',
  country: 'país',
  postal_code: 'código postal',
  quantity: 'cantidad',
  seller_id: 'vendedor',
  variant_id: 'variante',
  original_filename: 'archivo original',
  original_format: 'formato original',
  processed_format: 'formato procesado',
  width: 'ancho',
  height: 'alto',
  original_size_bytes: 'tamaño original',
  processed_size_bytes: 'tamaño procesado',
  original_sha256: 'hash SHA-256 original',
  perceptual_hash: 'hash perceptual',
  has_warnings: 'advertencias',
  metadata_verified_clean: 'metadatos verificados',
  image_id: 'imagen',
  exiftool_version: 'versión de ExifTool',
  warning_codes: 'advertencias',
  status: 'estado',
  condition: 'condición',
  delivery: 'entrega',
  pickup: 'retiro',
  payment: 'pago',
  tags: 'etiquetas',
  image_ids: 'imágenes',
  version_number: 'número de versión',
  publication_id: 'publicación',
}

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  'category.created': 'Categoría creada',
  'category.updated': 'Categoría actualizada',
  'product.created': 'Producto creado',
  'product.updated': 'Producto actualizado',
  'product.archived': 'Producto archivado',
  'product.reactivated': 'Producto reactivado',
  'product_variant.created': 'Variante creada',
  'product_variant.updated': 'Variante actualizada',
  'seller.created': 'Vendedor creado',
  'seller.updated': 'Vendedor actualizado',
  'seller.archived': 'Vendedor archivado',
  'seller.reactivated': 'Vendedor reactivado',
  'seller_group.created': 'Grupo creado',
  'seller_group.updated': 'Grupo actualizado',
  'location.created': 'Ubicación creada',
  'location.updated': 'Ubicación actualizada',
  'stock.confirmed': 'Stock confirmado',
  'stock.updated': 'Stock actualizado',
  'image_asset.uploaded': 'Imagen cargada',
  'image_asset.archived': 'Imagen archivada',
  'image_asset.reactivated': 'Imagen reactivada',
  'publication.created': 'Publicación creada',
  'publication.updated': 'Publicación actualizada',
  'publication.status.updated': 'Estado de publicación actualizado',
  'publication.images.updated': 'Imágenes de la publicación actualizadas',
  'publication_version.created': 'Versión de publicación guardada',
}

export function eventTypeLabel(eventType: string): string {
  return EVENT_TYPE_LABELS[eventType] ?? eventType
}

export function formatPayload(payload: Record<string, unknown> | null | undefined): string {
  if (!payload) {
    return '—'
  }
  const entries = Object.entries(payload).filter(([key]) => key !== 'fields')
  if (entries.length === 0) {
    return '—'
  }
  return entries
    .map(([key, value]) => `${fieldLabel(key)}: ${formatChangeValue(value)}`)
    .join(' · ')
}

export function formatChangeValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '—'
  }
  if (typeof value === 'string') {
    return value === '' ? '""' : value
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  return JSON.stringify(value)
}

export function parseOptionsText(text: string): string[] {
  const seen = new Set<string>()
  const options: string[] = []
  for (const part of text.split(/[,\n]/)) {
    const cleaned = part.trim()
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned)
      options.push(cleaned)
    }
  }
  return options
}

export function formatAttributeType(type: string): string {
  switch (type) {
    case 'select':
      return 'selección'
    case 'number':
      return 'número'
    case 'boolean':
      return 'booleano'
    default:
      return 'texto'
  }
}

const byteFormatter = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 1,
})

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes) || bytes < 0) {
    return '—'
  }
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${byteFormatter.format(bytes / 1024)} KB`
  }
  return `${byteFormatter.format(bytes / (1024 * 1024))} MB`
}
