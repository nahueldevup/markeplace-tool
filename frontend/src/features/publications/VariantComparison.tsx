import { Alert, Button, Input } from '@heroui/react'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { getErrorMessage } from '../../lib/api/errors'
import type { ProductRead, SellerRead } from '../../lib/api/types'
import { formatAttributes, formatAttributeValue, formatPrice } from '../../lib/format'
import { updateVariant } from '../catalog/api'
import { upsertStock } from '../commercial/api'

type StockEdit = {
  variantId: number
  sellerId: number
  quantity: string
  reason: string
}

export function VariantComparison({
  product,
  sellers,
  onChanged,
}: {
  product: ProductRead | null
  sellers: SellerRead[]
  onChanged: () => Promise<void> | void
}) {
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({})
  const [stockEdit, setStockEdit] = useState<StockEdit | null>(null)

  const priceMutation = useMutation({
    mutationFn: (input: { variantId: number; price: string }) =>
      updateVariant(input.variantId, {
        price: input.price,
        reason: 'Ajuste de precio desde la pantalla de publicación',
      }),
    onSuccess: async () => {
      await onChanged()
    },
  })

  const stockMutation = useMutation({
    mutationFn: (input: StockEdit) =>
      upsertStock({
        seller_id: input.sellerId,
        variant_id: input.variantId,
        quantity: Number(input.quantity),
        reason: input.reason.trim(),
      }),
    onSuccess: async () => {
      setStockEdit(null)
      await onChanged()
    },
  })

  if (!product) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted">
        Seleccioná un producto para comparar sus variantes y el stock confirmado por vendedor.
      </p>
    )
  }
  if (product.variants.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted">
        El producto no tiene variantes. Agregalas desde el detalle del producto en el catálogo.
      </p>
    )
  }

  const stockFor = (variantId: number, sellerId: number): number => {
    const variant = product.variants.find((item) => item.id === variantId)
    return variant?.stock.find((record) => record.seller_id === sellerId)?.quantity ?? 0
  }

  return (
    <div className="flex flex-col gap-3">
      {priceMutation.error ? (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>No se pudo actualizar el precio</Alert.Title>
            <Alert.Description>{getErrorMessage(priceMutation.error)}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      {stockMutation.error ? (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>No se pudo confirmar el stock</Alert.Title>
            <Alert.Description>{getErrorMessage(stockMutation.error)}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <th className="py-2 pr-4 font-medium">Variante</th>
              <th className="py-2 pr-4 font-medium">Precio</th>
              {sellers.map((seller) => (
                <th key={seller.id} className="py-2 pr-4 font-medium">
                  {seller.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {product.variants.map((variant) => {
              const draft = priceDrafts[variant.id]
              const priceChanged =
                draft !== undefined && draft !== (variant.price ?? '') && draft !== ''
              return (
                <tr
                  key={variant.id}
                  className="border-b border-border/60 align-top last:border-b-0"
                >
                  <td className="py-3 pr-4">
                    <div className="flex flex-col text-xs">
                      <span className="font-medium text-foreground">
                        {variant.sku ?? `Variante #${variant.id}`}
                      </span>
                      <span className="text-muted">{formatAttributes(variant.attributes)}</span>
                      {!variant.is_active ? (
                        <span className="text-warning">Variante archivada</span>
                      ) : null}
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-1.5">
                      <Input
                        aria-label={`Precio de ${variant.sku ?? `variante ${variant.id}`}`}
                        className="w-32"
                        value={draft ?? variant.price ?? ''}
                        onChange={(event) =>
                          setPriceDrafts((previous) => ({
                            ...previous,
                            [variant.id]: event.target.value,
                          }))
                        }
                      />
                      {priceChanged ? (
                        <Button
                          size="sm"
                          isDisabled={priceMutation.isPending}
                          onPress={() => {
                            void priceMutation
                              .mutateAsync({ variantId: variant.id, price: draft })
                              .then(() => {
                                setPriceDrafts((previous) => {
                                  const next = { ...previous }
                                  delete next[variant.id]
                                  return next
                                })
                              })
                              .catch(() => undefined)
                          }}
                        >
                          Guardar
                        </Button>
                      ) : (
                        <span className="text-xs text-muted">{formatPrice(variant.price)}</span>
                      )}
                    </div>
                  </td>
                  {sellers.map((seller) => {
                    const quantity = stockFor(variant.id, seller.id)
                    const isEditing =
                      stockEdit?.variantId === variant.id && stockEdit.sellerId === seller.id
                    return (
                      <td key={seller.id} className="py-3 pr-4">
                        {isEditing && stockEdit ? (
                          <div className="flex w-44 flex-col gap-1.5">
                            <Input
                              aria-label={`Cantidad para ${seller.name}`}
                              type="number"
                              min={0}
                              value={stockEdit.quantity}
                              onChange={(event) =>
                                setStockEdit({ ...stockEdit, quantity: event.target.value })
                              }
                            />
                            <Input
                              aria-label={`Motivo del ajuste de stock para ${seller.name}`}
                              placeholder="Motivo (obligatorio)"
                              value={stockEdit.reason}
                              onChange={(event) =>
                                setStockEdit({ ...stockEdit, reason: event.target.value })
                              }
                            />
                            <div className="flex gap-1.5">
                              <Button
                                size="sm"
                                isDisabled={
                                  stockMutation.isPending ||
                                  stockEdit.reason.trim() === '' ||
                                  !/^\d+$/.test(stockEdit.quantity)
                                }
                                onPress={() => {
                                  void stockMutation.mutateAsync(stockEdit).catch(() => undefined)
                                }}
                              >
                                {stockMutation.isPending ? 'Guardando…' : 'Confirmar'}
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onPress={() => {
                                  stockMutation.reset()
                                  setStockEdit(null)
                                }}
                              >
                                Cancelar
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span
                              className={
                                quantity > 0
                                  ? 'rounded-full bg-success-soft px-2 py-0.5 text-xs font-medium text-success-soft-foreground'
                                  : 'rounded-full bg-default-soft px-2 py-0.5 text-xs text-muted'
                              }
                            >
                              {quantity} u.
                            </span>
                            <button
                              type="button"
                              className="text-xs font-medium text-accent hover:underline"
                              onClick={() => {
                                stockMutation.reset()
                                setStockEdit({
                                  variantId: variant.id,
                                  sellerId: seller.id,
                                  quantity: String(quantity),
                                  reason: '',
                                })
                              }}
                            >
                              Ajustar
                            </button>
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        Los ajustes de precio y stock se guardan en el catálogo y en la bitácora con su motivo; no
        son datos inventados por la publicación. Atributos de referencia:{' '}
        {product.variants
          .map((variant) =>
            Object.entries(variant.attributes)
              .map(([key, value]) => `${key}: ${formatAttributeValue(value)}`)
              .join(', '),
          )
          .filter(Boolean)
          .join(' · ') || 'sin atributos'}
        .
      </p>
    </div>
  )
}
