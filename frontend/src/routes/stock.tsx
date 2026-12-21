import { Alert, Button, Card } from '@heroui/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import {
  FieldLabel,
  FormTextArea,
  FormTextField,
  nativeSelectClassName,
} from '../components/FormControls'
import { IconLayers, IconPackage } from '../components/icons'
import { PageHeader } from '../components/PageHeader'
import { EmptyState, LoadingCard, QueryErrorAlert } from '../components/QueryFeedback'
import { SectionHeader } from '../components/SectionHeader'
import {
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '../components/Table'
import { listProducts } from '../features/catalog/api'
import { listSellers, listStock, upsertStock } from '../features/commercial/api'
import { getErrorMessage } from '../lib/api/errors'
import { formatAttributes, formatDateTime } from '../lib/format'

export const Route = createFileRoute('/stock')({
  component: StockPage,
})

const stockFormSchema = z.object({
  sellerId: z.string().min(1, 'Seleccioná un vendedor'),
  variantId: z.string().min(1, 'Seleccioná una variante'),
  quantity: z
    .string()
    .trim()
    .refine((value) => /^\d+$/.test(value), 'Ingresá una cantidad entera')
    .refine((value) => {
      const numeric = Number(value)
      return Number.isInteger(numeric) && numeric >= 0 && numeric <= 1_000_000
    }, 'La cantidad debe estar entre 0 y 1.000.000'),
  reason: z
    .string()
    .trim()
    .min(1, 'El motivo es obligatorio y queda registrado en la bitácora')
    .max(500, 'Máximo 500 caracteres'),
})

type StockFormValues = z.infer<typeof stockFormSchema>

const EMPTY_VALUES: StockFormValues = {
  sellerId: '',
  variantId: '',
  quantity: '',
  reason: '',
}

function StockPage() {
  const queryClient = useQueryClient()
  const [filterSellerId, setFilterSellerId] = useState('')
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const sellersQuery = useQuery({
    queryKey: ['sellers', { includeInactive: true }],
    queryFn: () => listSellers(true),
  })
  const productsQuery = useQuery({
    queryKey: ['products', { scope: 'stock' }],
    queryFn: () => listProducts(),
  })
  const stockQuery = useQuery({
    queryKey: ['stock', { sellerId: filterSellerId }],
    queryFn: () => listStock(filterSellerId ? Number(filterSellerId) : undefined),
  })

  const { control, register, handleSubmit, reset, formState } = useForm<StockFormValues>({
    resolver: zodResolver(stockFormSchema),
    defaultValues: EMPTY_VALUES,
  })
  const { errors } = formState

  const mutation = useMutation({
    mutationFn: async (values: StockFormValues) =>
      upsertStock({
        seller_id: Number(values.sellerId),
        variant_id: Number(values.variantId),
        quantity: Number(values.quantity),
        reason: values.reason.trim(),
      }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries()
      setSuccessMessage(
        `${saved.product_name}${saved.variant_sku ? ` (${saved.variant_sku})` : ''} · ${saved.seller_name}: ${saved.quantity} unidades confirmadas.`,
      )
      reset({
        sellerId: String(saved.seller_id),
        variantId: '',
        quantity: '',
        reason: '',
      })
    },
  })

  const onValid = (values: StockFormValues) => {
    setSuccessMessage(null)
    void mutation.mutateAsync(values).catch(() => undefined)
  }

  const sellers = sellersQuery.data ?? []
  const activeSellers = sellers.filter((seller) => seller.is_active)
  const activeVariantOptions = (productsQuery.data ?? []).flatMap((product) =>
    product.variants
      .filter((variant) => variant.is_active && product.is_active)
      .map((variant) => ({
        id: variant.id,
        label: `${product.name} · ${variant.sku ?? `Variante #${variant.id}`} · ${formatAttributes(variant.attributes)}`,
      })),
  )
  const stockRecords = stockQuery.data ?? []
  const canRegisterStock = activeSellers.length > 0 && activeVariantOptions.length > 0

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Stock confirmado"
        description="El stock real se registra por variante y vendedor. Cada confirmación requiere motivo y queda auditada; las variantes sin stock confirmado no deben anunciarse."
        icon={<IconLayers className="size-6" />}
      />

      <section className="flex flex-col gap-4" aria-labelledby="stock-form-title">
        <SectionHeader
          id="stock-form-title"
          title="Confirmar disponibilidad"
          description="Registrar la cantidad física confirmada por un vendedor para una variante activa."
          icon={<IconLayers className="size-[18px]" />}
        />

        {sellersQuery.isError ? (
          <QueryErrorAlert
            title="No se pudieron cargar los vendedores"
            error={sellersQuery.error}
          />
        ) : null}
        {productsQuery.isError ? (
          <QueryErrorAlert
            title="No se pudieron cargar los productos"
            error={productsQuery.error}
          />
        ) : null}

        {!sellersQuery.isPending && !productsQuery.isPending && !canRegisterStock ? (
          <Alert status="accent">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>Faltan datos para confirmar stock</Alert.Title>
              <Alert.Description>
                Necesitás al menos un vendedor activo y una variante activa de un producto activo.{' '}
                {activeSellers.length === 0 ? (
                  <Link to="/vendedores" className="font-medium underline">
                    Cargar vendedores
                  </Link>
                ) : (
                  <Link to="/catalogo" className="font-medium underline">
                    Cargar catálogo
                  </Link>
                )}
              </Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}

        <Card className="gap-4 p-5">
          <Card.Content>
            <form
              className="flex flex-col gap-4"
              onSubmit={handleSubmit(onValid)}
              onChange={() => setSuccessMessage(null)}
            >
              {mutation.error ? (
                <Alert status="danger">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Title>No se pudo confirmar el stock</Alert.Title>
                    <Alert.Description>{getErrorMessage(mutation.error)}</Alert.Description>
                  </Alert.Content>
                </Alert>
              ) : null}
              {successMessage ? (
                <Alert status="success">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Title>Stock confirmado</Alert.Title>
                    <Alert.Description>{successMessage}</Alert.Description>
                  </Alert.Content>
                </Alert>
              ) : null}

              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <FieldLabel htmlFor="stock-seller" isRequired>
                    Vendedor
                  </FieldLabel>
                  <select
                    id="stock-seller"
                    className={nativeSelectClassName}
                    disabled={!canRegisterStock}
                    {...register('sellerId')}
                  >
                    <option value="">Seleccioná un vendedor…</option>
                    {activeSellers.map((seller) => (
                      <option key={seller.id} value={String(seller.id)}>
                        {seller.name}
                      </option>
                    ))}
                  </select>
                  {errors.sellerId?.message ? (
                    <p className="text-sm text-danger" role="alert">
                      {errors.sellerId.message}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  <FieldLabel htmlFor="stock-variant" isRequired>
                    Variante
                  </FieldLabel>
                  <select
                    id="stock-variant"
                    className={nativeSelectClassName}
                    disabled={!canRegisterStock}
                    {...register('variantId')}
                  >
                    <option value="">Seleccioná una variante…</option>
                    {activeVariantOptions.map((variant) => (
                      <option key={variant.id} value={String(variant.id)}>
                        {variant.label}
                      </option>
                    ))}
                  </select>
                  {errors.variantId?.message ? (
                    <p className="text-sm text-danger" role="alert">
                      {errors.variantId.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-[180px_minmax(0,1fr)] md:items-start">
                <FormTextField
                  control={control}
                  name="quantity"
                  label="Cantidad física"
                  placeholder="Ej.: 4"
                  type="number"
                  min={0}
                  step={1}
                  isRequired
                />
                <FormTextArea
                  control={control}
                  name="reason"
                  label="Motivo"
                  placeholder="Ej.: conteo físico, venta registrada, reposición…"
                  rows={2}
                  isRequired
                />
              </div>

              <div className="flex items-center justify-end border-t border-border/60 pt-4">
                <Button
                  onPress={() => void handleSubmit(onValid)()}
                  isDisabled={mutation.isPending || !canRegisterStock}
                >
                  {mutation.isPending ? 'Confirmando…' : 'Confirmar stock'}
                </Button>
              </div>
            </form>
          </Card.Content>
        </Card>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="stock-list-title">
        <SectionHeader
          id="stock-list-title"
          title="Registros de stock"
          description="Disponibilidad confirmada por variante y vendedor. Los vendedores, productos o variantes archivados se marcan y no cuentan para nuevas publicaciones."
          icon={<IconPackage className="size-[18px]" />}
          actions={
            <div className="flex min-w-56 flex-col gap-1.5">
              <FieldLabel htmlFor="stock-filter-seller">Filtrar por vendedor</FieldLabel>
              <select
                id="stock-filter-seller"
                className={nativeSelectClassName}
                value={filterSellerId}
                onChange={(event) => setFilterSellerId(event.target.value)}
              >
                <option value="">Todos los vendedores</option>
                {sellers.map((seller) => (
                  <option key={seller.id} value={String(seller.id)}>
                    {seller.name}
                    {seller.is_active ? '' : ' (archivado)'}
                  </option>
                ))}
              </select>
            </div>
          }
        />

        {stockQuery.isPending ? <LoadingCard label="Cargando stock…" /> : null}
        {stockQuery.isError ? (
          <QueryErrorAlert title="No se pudo cargar el stock" error={stockQuery.error} />
        ) : null}
        {stockQuery.data && stockRecords.length === 0 ? (
          <EmptyState icon={<IconLayers className="size-5" />}>
            {filterSellerId
              ? 'Este vendedor todavía no tiene stock confirmado.'
              : 'Todavía no hay stock confirmado. Usá el formulario para registrar la primera disponibilidad.'}
          </EmptyState>
        ) : null}
        {stockRecords.length > 0 ? (
          <TableCard minWidthClass="min-w-[900px]">
            <TableHead>
              <TableHeaderCell>Producto</TableHeaderCell>
              <TableHeaderCell>Variante</TableHeaderCell>
              <TableHeaderCell>Vendedor</TableHeaderCell>
              <TableHeaderCell className="text-right">Cantidad</TableHeaderCell>
              <TableHeaderCell>Estado</TableHeaderCell>
              <TableHeaderCell>Actualizado</TableHeaderCell>
            </TableHead>
            <TableBody>
              {stockRecords.map((record) => {
                const hasInactive =
                  !record.seller_active || !record.variant_active || !record.product_active
                return (
                  <TableRow key={record.id}>
                    <TableCell>
                      <Link
                        to="/catalogo/productos/$productId"
                        params={{ productId: String(record.product_id) }}
                        className="font-medium text-foreground transition-colors hover:text-accent"
                      >
                        {record.product_name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col text-xs">
                        <span className="font-medium text-foreground">
                          {record.variant_sku ?? `Variante #${record.variant_id}`}
                        </span>
                        <span className="text-muted">
                          {formatAttributes(record.variant_attributes)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Link
                        to="/vendedores/$sellerId"
                        params={{ sellerId: String(record.seller_id) }}
                        className="font-medium text-foreground transition-colors hover:text-accent"
                      >
                        {record.seller_name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {record.quantity}
                    </TableCell>
                    <TableCell>
                      {hasInactive ? (
                        <div className="flex flex-wrap gap-1">
                          {!record.seller_active ? (
                            <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning-soft-foreground">
                              Vendedor archivado
                            </span>
                          ) : null}
                          {!record.product_active ? (
                            <span className="rounded-full bg-default-soft px-2 py-0.5 text-xs text-muted">
                              Producto archivado
                            </span>
                          ) : null}
                          {!record.variant_active ? (
                            <span className="rounded-full bg-default-soft px-2 py-0.5 text-xs text-muted">
                              Variante archivada
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success-soft-foreground">
                          <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
                          Confirmado
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted">
                      {formatDateTime(record.updated_at)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </TableCard>
        ) : null}
      </section>
    </div>
  )
}
