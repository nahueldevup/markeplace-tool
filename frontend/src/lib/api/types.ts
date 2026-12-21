import type { components } from './schema'

export type AttributeDefinition = components['schemas']['AttributeDefinition']
export type AttributeType = AttributeDefinition['type']

export type CategoryCreate = components['schemas']['CategoryCreate']
export type CategoryUpdate = components['schemas']['CategoryUpdate']
export type CategoryRead = components['schemas']['CategoryRead']

export type ProductCreate = components['schemas']['ProductCreate']
export type ProductUpdate = components['schemas']['ProductUpdate']
export type ProductRead = components['schemas']['ProductRead']

export type VariantCreate = components['schemas']['VariantCreate']
export type VariantUpdate = components['schemas']['VariantUpdate']
export type VariantRead = components['schemas']['VariantRead']

export type SellerCreate = components['schemas']['SellerCreate']
export type SellerUpdate = components['schemas']['SellerUpdate']
export type SellerRead = components['schemas']['SellerRead']

export type SellerGroupCreate = components['schemas']['SellerGroupCreate']
export type SellerGroupUpdate = components['schemas']['SellerGroupUpdate']
export type SellerGroupRead = components['schemas']['SellerGroupRead']

export type LocationCreate = components['schemas']['LocationCreate']
export type LocationUpdate = components['schemas']['LocationUpdate']
export type LocationRead = components['schemas']['LocationRead']

export type StockUpsertRequest = components['schemas']['StockUpsertRequest']
export type StockRead = components['schemas']['StockRead']

export type ChangeLogRead = components['schemas']['ChangeLogRead']
export type ChangeLogPage = components['schemas']['ChangeLogPage']
export type AuditEventRead = components['schemas']['AuditEventRead']
export type AuditEventPage = components['schemas']['AuditEventPage']
export type OverviewRead = components['schemas']['OverviewRead']
export type StateChangeRequest = components['schemas']['StateChangeRequest']

export type ImageAssetRead = components['schemas']['ImageAssetRead']
export type ImageAssetDetailRead = components['schemas']['ImageAssetDetailRead']
export type ImageWarning = components['schemas']['ImageWarning']
export type QualityReport = components['schemas']['QualityReport']
export type MetadataReport = components['schemas']['MetadataReport']

export type PublicationCreate = components['schemas']['PublicationCreate']
export type PublicationUpdate = components['schemas']['PublicationUpdate']
export type PublicationRead = components['schemas']['PublicationRead']
export type PublicationVersionRead = components['schemas']['PublicationVersionRead']
export type PublicationImageRead = components['schemas']['PublicationImageRead']
export type PublicationStatusRequest = components['schemas']['PublicationStatusRequest']
export type PublicationImageAssignment = components['schemas']['PublicationImageAssignment']
