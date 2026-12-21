import { Button, Checkbox } from '@heroui/react'
import { useState } from 'react'
import type { CategoryRead, ProductRead, PublicationRead, SellerRead } from '../../lib/api/types'
import { formatAttributes, formatPrice } from '../../lib/format'

const CHECKLIST_STEPS = [
  'Elegí las imágenes definitivas y verificá que el original esté conservado.',
  'Copiá el título y la descripción en Marketplace.',
  'Seleccioná la categoría y completá los atributos que pida el sitio.',
  'Cargá el precio real de cada variante y confirmá el stock por vendedor.',
  'Revisá condición, entrega, retiro y medios de pago antes de publicar.',
  'Publicá manualmente y guardá el enlace para la fase de seguimiento.',
]

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
    return false
  } catch {
    return false
  }
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  const hasValue = value.trim() !== ''
  return (
    <div className="flex flex-col gap-1 border-b border-border/60 py-2 last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
        {hasValue ? (
          <Button
            size="sm"
            variant="secondary"
            onPress={() => {
              void copyText(value).then((ok) => {
                if (ok) {
                  setCopied(true)
                  window.setTimeout(() => setCopied(false), 1500)
                }
              })
            }}
          >
            {copied ? 'Copiado' : 'Copiar'}
          </Button>
        ) : null}
      </div>
      <span className="whitespace-pre-wrap break-words text-sm">
        {hasValue ? value : 'Sin definir'}
      </span>
    </div>
  )
}

export function ManualKit({
  publication,
  product,
  category,
  sellers,
}: {
  publication: PublicationRead
  product: ProductRead | null
  category: CategoryRead | null
  sellers: SellerRead[]
}) {
  const [checkedSteps, setCheckedSteps] = useState<number[]>([])

  const sellerNames = sellers.map((seller) => seller.name).join(', ')
  const variantLines = (product?.variants ?? [])
    .map((variant) => {
      const stock = variant.stock
        .filter((record) => publication.seller_ids.includes(record.seller_id))
        .map((record) => `${record.seller_name}: ${record.quantity}`)
        .join(' · ')
      return `${variant.sku ?? `Variante #${variant.id}`} (${formatAttributes(
        variant.attributes,
      )}) · ${formatPrice(variant.price)}${stock ? ` · ${stock}` : ' · sin stock confirmado'}`
    })
    .join('\n')

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl border border-border bg-surface p-4">
        <h4 className="mb-2 text-sm font-semibold">Vista previa para publicar manualmente</h4>
        <CopyRow label="Título" value={publication.name} />
        <CopyRow label="Descripción" value={publication.description ?? ''} />
        <CopyRow label="Categoría" value={category?.name ?? ''} />
        <CopyRow label="Producto" value={product?.name ?? ''} />
        <CopyRow label="Variantes, precios y stock" value={variantLines} />
        <CopyRow label="Condición" value={publication.condition ?? ''} />
        <CopyRow label="Entrega" value={publication.delivery ?? ''} />
        <CopyRow label="Retiro" value={publication.pickup ?? ''} />
        <CopyRow label="Medios de pago" value={publication.payment ?? ''} />
        <CopyRow label="Etiquetas" value={publication.tags.join(', ')} />
        <CopyRow label="Vendedores" value={sellerNames} />
        <CopyRow
          label="Imágenes"
          value={publication.images
            .map((image) => `#${image.image_id} ${image.image_filename}`)
            .join('\n')}
        />
      </div>

      <div className="flex flex-col gap-3">
        <div>
          <h4 className="text-sm font-semibold">Checklist de publicación manual</h4>
          <p className="text-xs text-muted">
            Pasos de apoyo para publicar en Marketplace. El registro posterior de fecha, enlace y
            estado de la publicación será una fase siguiente, auditada.
          </p>
        </div>
        <ul className="flex flex-col gap-2">
          {CHECKLIST_STEPS.map((step, index) => (
            <li key={step}>
              <Checkbox
                id={`publication-checklist-${index}`}
                isSelected={checkedSteps.includes(index)}
                onChange={(selected) =>
                  setCheckedSteps((previous) =>
                    selected ? [...previous, index] : previous.filter((item) => item !== index),
                  )
                }
              >
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  <span className="text-sm">{step}</span>
                </Checkbox.Content>
              </Checkbox>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
