import { Alert, Button, Card } from '@heroui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { IconFileText, IconLayers, IconPackage, IconPlus, IconTag } from '../../../components/icons'
import { PageHeader } from '../../../components/PageHeader'
import {
  EmptyState,
  EntityStatusChip,
  LoadingCard,
  QueryErrorAlert,
} from '../../../components/QueryFeedback'
import { SectionHeader } from '../../../components/SectionHeader'
import { StateChangeModal } from '../../../components/StateChangeModal'
import {
  archiveProduct,
  getProduct,
  listCategories,
  reactivateProduct,
  updateVariant,
} from '../../../features/catalog/api'
import { ProductFormModal } from '../../../features/catalog/ProductFormModal'
import { VariantFormModal } from '../../../features/catalog/VariantFormModal'
import type { VariantRead } from '../../../lib/api/types'
import { formatAttributesWithLabels, formatDateTime, formatPrice } from '../../../lib/format'

export const Route = createFileRoute('/catalogo/productos/$productId')({
  component: ProductDetailPage,
})

type StateModalState = { kind: 'product' } | { kind: 'variant'; variant: VariantRead }

function BackToCatalogLink() {
  return (
    <Link
      to="/catalogo"
      className="inline-flex w-fit items-center rounded-lg text-sm font-medium text-muted transition-colors hover:text-foreground"
    >
      ← Volver al catálogo
    </Link>
  )
}

function ProductDetailPage() {
  const { productId } = Route.useParams()
  const numericId = Number(productId)
  const isValidId = Number.isInteger(numericId) && numericId > 0
  const queryClient = useQueryClient()
  const [productEditOpen, setProductEditOpen] = useState(false)
  const [variantForm, setVariantForm] = useState<{
    isOpen: boolean
    variant: VariantRead | null
  }>({ isOpen: false, variant: null })
  const [stateModal, setStateModal] = useState<StateModalState | null>(null)

  const productQuery = useQuery({
    queryKey: ['product', numericId],
    queryFn: () => getProduct(numericId),
    enabled: isValidId,
  })

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
  })

  const stateMutation = useMutation({
    mutationFn: async (input: {
      kind: 'product' | 'variant'
      id: number
      active: boolean
      reason?: string
    }) => {
      if (input.kind === 'product') {
        return input.active
          ? reactivateProduct(input.id, input.reason)
          : archiveProduct(input.id, input.reason)
      }
      return updateVariant(input.id, { is_active: input.active, reason: input.reason })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries()
    },
  })

  if (!isValidId) {
    return (
      <div className="flex flex-col gap-4">
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Identificador inválido</Alert.Title>
            <Alert.Description>El producto solicitado no existe.</Alert.Description>
          </Alert.Content>
        </Alert>
        <BackToCatalogLink />
      </div>
    )
  }

  if (productQuery.isPending) {
    return <LoadingCard label="Cargando producto…" />
  }

  if (productQuery.isError || !productQuery.data) {
    return (
      <div className="flex flex-col gap-4">
        <QueryErrorAlert title="No se pudo cargar el producto" error={productQuery.error} />
        <BackToCatalogLink />
      </div>
    )
  }

  const product = productQuery.data
  const categories = categoriesQuery.data ?? []
  const category = categories.find((item) => item.id === product.category_id)
  const definitions = category?.attributes ?? []

  return (
    <div className="flex flex-col gap-8">
      <BackToCatalogLink />

      <PageHeader
        title={product.name}
        description={`${product.category_name}${product.brand ? ` · ${product.brand}` : ''}`}
        icon={<IconPackage className="size-6" />}
        actions={
          <>
            <Button variant="secondary" onPress={() => setProductEditOpen(true)}>
              Editar producto
            </Button>
            <Button
              variant={product.is_active ? 'danger-soft' : 'primary'}
              onPress={() => {
                stateMutation.reset()
                setStateModal({ kind: 'product' })
              }}
            >
              {product.is_active ? 'Archivar producto' : 'Reactivar producto'}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <EntityStatusChip isActive={product.is_active} />
        <span className="text-xs text-muted">
          Creado {formatDateTime(product.created_at)} · Actualizado{' '}
          {formatDateTime(product.updated_at)}
        </span>
      </div>

      {!product.is_active ? (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Producto archivado</Alert.Title>
            <Alert.Description>
              Sus variantes no se ofrecen para nuevas publicaciones ni admiten stock nuevo hasta
              reactivar el producto.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <Card className="gap-4 p-5">
        <Card.Header className="flex-row items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-muted">
            <IconFileText className="size-4" />
          </span>
          <Card.Title className="text-base font-semibold tracking-tight">
            Información del producto
          </Card.Title>
        </Card.Header>
        <Card.Content className="gap-4">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                Categoría
              </dt>
              <dd className="text-sm text-foreground">{product.category_name}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                Marca
              </dt>
              <dd className="text-sm text-foreground">{product.brand ?? 'Sin marca'}</dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:col-span-2">
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                Descripción
              </dt>
              <dd className="text-sm whitespace-pre-line text-foreground">
                {product.description ?? 'Sin descripción'}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:col-span-2">
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                Notas internas
              </dt>
              <dd className="text-sm whitespace-pre-line text-foreground">
                {product.notes ?? 'Sin notas'}
              </dd>
            </div>
          </dl>
          {category && category.attributes.length > 0 ? (
            <div className="border-t border-border/70 pt-4">
              <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                Atributos que pide esta categoría
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {category.attributes.map((attribute) => (
                  <span
                    key={attribute.key}
                    className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-surface-secondary/60 px-2 py-1 text-xs text-muted"
                  >
                    <span className="font-medium text-foreground">{attribute.label}</span>
                    {attribute.required ? (
                      <span className="text-accent-soft-foreground">· obligatorio</span>
                    ) : null}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </Card.Content>
      </Card>

      <section className="flex flex-col gap-4" aria-labelledby="variants-title">
        <SectionHeader
          id="variants-title"
          title="Variantes"
          description="El stock real se registra por variante y vendedor. Sin stock confirmado, la variante no debe anunciarse."
          icon={<IconLayers className="size-[18px]" />}
          actions={
            <>
              {!category && categoriesQuery.isSuccess ? (
                <span className="text-xs text-muted">No se encontró la categoría del producto</span>
              ) : null}
              <Button
                onPress={() => setVariantForm({ isOpen: true, variant: null })}
                isDisabled={!category}
              >
                <IconPlus />
                Agregar variante
              </Button>
            </>
          }
        />

        {categoriesQuery.isError ? (
          <QueryErrorAlert
            title="No se pudieron cargar los atributos de la categoría"
            error={categoriesQuery.error}
          />
        ) : null}

        {product.variants.length === 0 ? (
          <EmptyState icon={<IconLayers className="size-5" />}>
            Este producto todavía no tiene variantes. Agregá la primera para definir SKU, atributos
            y precio.
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-4">
            {product.variants.map((variant) => (
              <Card key={variant.id} className="gap-4 p-5">
                <Card.Header className="flex-row flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-surface-secondary text-muted">
                      <IconTag className="size-5" />
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <Card.Title className="text-base font-semibold tracking-tight">
                        {variant.sku ?? `Variante #${variant.id}`}
                      </Card.Title>
                      <Card.Description>
                        {formatAttributesWithLabels(variant.attributes, definitions)}
                      </Card.Description>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <EntityStatusChip isActive={variant.is_active} />
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={() => setVariantForm({ isOpen: true, variant })}
                      isDisabled={!category}
                    >
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant={variant.is_active ? 'danger-soft' : 'secondary'}
                      onPress={() => {
                        stateMutation.reset()
                        setStateModal({ kind: 'variant', variant })
                      }}
                    >
                      {variant.is_active ? 'Archivar' : 'Reactivar'}
                    </Button>
                  </div>
                </Card.Header>
                <Card.Content>
                  <div className="grid gap-4 rounded-2xl border border-border/70 bg-surface-secondary/40 p-4 sm:grid-cols-[150px_170px_minmax(0,1fr)]">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                        Precio
                      </span>
                      <span className="text-sm font-semibold text-foreground">
                        {formatPrice(variant.price)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                        Stock confirmado
                      </span>
                      <span className="text-sm font-semibold text-foreground">
                        {variant.total_stock} unidades
                      </span>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                        Disponibilidad por vendedor
                      </span>
                      {variant.stock.length === 0 ? (
                        <span className="text-sm text-muted">Sin stock confirmado</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {variant.stock.map((record) => (
                            <span
                              key={record.seller_id}
                              className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-foreground shadow-surface"
                            >
                              {record.seller_name}: {record.quantity}
                              {record.seller_active ? '' : ' (vendedor archivado)'}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </Card.Content>
              </Card>
            ))}
          </div>
        )}
      </section>

      <ProductFormModal
        isOpen={productEditOpen}
        onOpenChange={setProductEditOpen}
        categories={categories}
        product={product}
      />
      <VariantFormModal
        isOpen={variantForm.isOpen}
        onOpenChange={(isOpen) => setVariantForm((previous) => ({ ...previous, isOpen }))}
        product={product}
        category={category}
        variant={variantForm.variant}
      />
      {stateModal ? (
        <StateChangeModal
          isOpen
          onOpenChange={(open) => {
            if (!open) {
              stateMutation.reset()
              setStateModal(null)
            }
          }}
          title={
            stateModal.kind === 'product'
              ? product.is_active
                ? 'Archivar producto'
                : 'Reactivar producto'
              : stateModal.variant.is_active
                ? 'Archivar variante'
                : 'Reactivar variante'
          }
          description={
            stateModal.kind === 'product'
              ? product.is_active
                ? `El producto "${product.name}" dejará de listarse entre los activos. Sus variantes conservan sus datos e historial.`
                : `El producto "${product.name}" volverá a estar disponible para preparar publicaciones.`
              : stateModal.variant.is_active
                ? 'La variante dejará de ofrecerse y no admitirá stock nuevo. Se conserva su historial.'
                : 'La variante volverá a estar disponible para preparar publicaciones y recibir stock.'
          }
          confirmLabel={
            stateModal.kind === 'product'
              ? product.is_active
                ? 'Archivar producto'
                : 'Reactivar producto'
              : stateModal.variant.is_active
                ? 'Archivar variante'
                : 'Reactivar variante'
          }
          destructive={
            stateModal.kind === 'product' ? product.is_active : stateModal.variant.is_active
          }
          isPending={stateMutation.isPending}
          error={stateMutation.error}
          onConfirm={async (reason) => {
            if (stateModal.kind === 'product') {
              await stateMutation.mutateAsync({
                kind: 'product',
                id: product.id,
                active: !product.is_active,
                reason,
              })
            } else {
              await stateMutation.mutateAsync({
                kind: 'variant',
                id: stateModal.variant.id,
                active: !stateModal.variant.is_active,
                reason,
              })
            }
          }}
        />
      ) : null}
    </div>
  )
}
