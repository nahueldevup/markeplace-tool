import type {
  AuditEventRead,
  CategoryRead,
  ChangeLogRead,
  ImageAssetDetailRead,
  ImageAssetRead,
  LocationRead,
  OverviewRead,
  ProductRead,
  PublicationRead,
  SellerGroupRead,
  SellerRead,
  StockRead,
  VariantRead,
} from '../lib/api/types'

const createdAt = '2026-12-01T10:00:00Z'
const updatedAt = '2026-12-02T11:30:00Z'

export const categoryFixture: CategoryRead = {
  id: 1,
  name: 'Indumentaria',
  description: 'Prendas de vestir',
  attributes: [
    {
      key: 'talle',
      label: 'Talle',
      type: 'select',
      required: true,
      options: ['S', 'M', 'L'],
    },
  ],
  product_count: 1,
  created_at: createdAt,
  updated_at: updatedAt,
}

export const variantFixture: VariantRead = {
  id: 11,
  product_id: 5,
  sku: 'CAM-M',
  attributes: { talle: 'M' },
  price: '25999.90',
  is_active: true,
  stock: [{ seller_id: 2, seller_name: 'Ana Pérez', seller_active: true, quantity: 3 }],
  total_stock: 3,
  created_at: createdAt,
  updated_at: updatedAt,
}

export const productFixture: ProductRead = {
  id: 5,
  category_id: 1,
  category_name: 'Indumentaria',
  name: 'Campera térmica',
  description: 'Campera impermeable',
  brand: 'Marca X',
  notes: null,
  is_active: true,
  variants: [variantFixture],
  created_at: createdAt,
  updated_at: updatedAt,
}

export const locationFixture: LocationRead = {
  id: 7,
  seller_id: 2,
  label: 'Depósito central',
  address_line: 'Av. Siempre Viva 742',
  city: 'Rosario',
  region: 'Santa Fe',
  country: 'Argentina',
  postal_code: '2000',
  notes: 'Retiro con cita',
  is_active: true,
  created_at: createdAt,
  updated_at: updatedAt,
}

export const sellerFixture: SellerRead = {
  id: 2,
  name: 'Ana Pérez',
  contact_name: 'Ana',
  phone: '+54 11 5555-0001',
  email: 'ana@example.com',
  notes: null,
  is_active: true,
  groups: [{ id: 3, name: 'Zona norte' }],
  locations: [locationFixture],
  stock_record_count: 1,
  confirmed_units: 3,
  created_at: createdAt,
  updated_at: updatedAt,
}

export const groupFixture: SellerGroupRead = {
  id: 3,
  name: 'Zona norte',
  description: 'Cobertura norte',
  sellers: [{ id: 2, name: 'Ana Pérez', is_active: true }],
  created_at: createdAt,
  updated_at: updatedAt,
}

export const stockFixture: StockRead = {
  id: 9,
  seller_id: 2,
  seller_name: 'Ana Pérez',
  seller_active: true,
  variant_id: 11,
  variant_sku: 'CAM-M',
  variant_attributes: { talle: 'M' },
  variant_active: true,
  product_id: 5,
  product_name: 'Campera térmica',
  product_active: true,
  quantity: 3,
  created_at: createdAt,
  updated_at: updatedAt,
}

export const overviewFixture: OverviewRead = {
  categories: 2,
  products_total: 4,
  products_active: 3,
  variants_total: 6,
  variants_active: 5,
  variants_without_confirmed_stock: 2,
  sellers_total: 3,
  sellers_active: 2,
  groups: 1,
  locations_total: 2,
  locations_active: 1,
  stock_records: 2,
  confirmed_units: 7,
  images_total: 3,
  images_active: 2,
  images_with_warnings: 1,
  publications_total: 2,
  publications_ready: 1,
}

export const changeFixture: ChangeLogRead = {
  id: 1,
  entity_type: 'product',
  entity_id: 5,
  field: 'name',
  old_value: null,
  new_value: 'Campera térmica',
  author: 'Operador de prueba',
  changed_at: updatedAt,
  reason: 'Alta de producto',
}

export const eventFixture: AuditEventRead = {
  id: 1,
  event_type: 'product.created',
  entity_type: 'product',
  entity_id: 5,
  actor: 'Operador de prueba',
  occurred_at: updatedAt,
  payload: { name: 'Campera térmica', category_id: 1 },
}

export const imageFixture: ImageAssetRead = {
  id: 14,
  original_filename: 'campera-frente.jpg',
  original_format: 'JPEG',
  processed_format: 'JPEG',
  mime_type_original: 'image/jpeg',
  mime_type_processed: 'image/jpeg',
  original_size_bytes: 2457600,
  processed_size_bytes: 812300,
  thumbnail_size_bytes: 20444,
  width: 1200,
  height: 900,
  exif_orientation: 6,
  orientation_corrected: true,
  original_sha256: 'a'.repeat(64),
  processed_sha256: 'b'.repeat(64),
  perceptual_hash: '6a6a6a6a6a6a6a6a',
  pipeline_version: '1.0',
  has_warnings: false,
  warnings: [],
  metadata_verified_clean: true,
  exiftool_version: '13.25',
  is_active: true,
  created_at: createdAt,
  updated_at: updatedAt,
}

export const imageDetailFixture: ImageAssetDetailRead = {
  ...imageFixture,
  quality_report: {
    brightness: 180.7,
    brightness_level: 'balanced',
    sharpness: 22.2,
    sharpness_level: 'sharp',
    resolution_level: 'ok',
    min_side: 900,
    megapixels: 1.08,
  },
  metadata_report: {
    exiftool_version: '13.25',
    cleanup_tool: 'exiftool',
    cleanup_applied: true,
    verified_clean: true,
    original_immutable: true,
    removed_fields: ['IFD0:Make', 'IFD0:Model', 'GPS:GPSLatitude', 'GPS:GPSLongitude'],
    sensitive_fields_found: ['IFD0:Make', 'GPS:GPSLatitude'],
    original_metadata: {
      'ExifTool:ExifToolVersion': 13.25,
      'IFD0:Make': 'TestMake',
      'GPS:GPSLatitude': -34.6,
    },
    processed_metadata: {
      'ExifTool:ExifToolVersion': 13.25,
      'File:MIMEType': 'image/jpeg',
    },
  },
}

export const warningImageFixture: ImageAssetRead = {
  ...imageFixture,
  id: 15,
  original_filename: 'campera-repetida.jpg',
  has_warnings: true,
  warnings: [
    {
      code: 'visual_similarity',
      category: 'duplicate',
      message: 'Similar visualmente a la imagen #14 (campera-frente.jpg; distancia 0 de 64).',
      related_image_id: 14,
      distance: 0,
    },
    {
      code: 'low_resolution',
      category: 'quality',
      message: 'Resolución baja: el lado menor mide 400 px (se recomienda al menos 800 px).',
    },
  ],
}

export const archivedImageFixture: ImageAssetRead = {
  ...imageFixture,
  id: 16,
  original_filename: 'campera-vieja.jpg',
  is_active: false,
}

export const publicationFixture: PublicationRead = {
  id: 21,
  name: 'Campera térmica · lote verano',
  description: 'Descripción preparada para publicar',
  notes: null,
  status: 'borrador',
  category_id: 1,
  product_id: 5,
  condition: 'Nuevo',
  delivery: null,
  pickup: null,
  payment: null,
  tags: ['Indumentaria'],
  seller_ids: [2],
  versions: [
    {
      id: 41,
      version_number: 1,
      data: { status: 'borrador', name: 'Campera térmica · lote verano' },
      created_at: createdAt,
      updated_at: updatedAt,
    },
  ],
  images: [
    {
      id: 31,
      image_id: 14,
      image_filename: 'campera-frente.jpg',
      image_width: 1200,
      image_height: 900,
    },
  ],
  created_at: createdAt,
  updated_at: updatedAt,
}
