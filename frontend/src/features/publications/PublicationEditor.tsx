import { Alert, Button, Card, Input, Label, TextArea, TextField } from '@heroui/react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { FieldLabel, nativeSelectClassName } from '../../components/FormControls'
import {
  IconFileText,
  IconImage,
  IconLayers,
  IconMegaphone,
  IconShieldCheck,
  IconUsers,
} from '../../components/icons'
import { getErrorMessage } from '../../lib/api/errors'
import type {
  CategoryRead,
  ImageAssetRead,
  ProductRead,
  PublicationRead,
  SellerGroupRead,
  SellerRead,
} from '../../lib/api/types'
import { formatDateTime } from '../../lib/format'
import {
  assignPublicationImages,
  getPublicationIssues,
  setPublicationStatus,
  updatePublication,
} from './api'
import { ImagePicker } from './ImagePicker'
import { publicationStatusLabel, publicationStatusTone } from './labels'
import { ManualKit } from './ManualKit'
import { SellerPicker } from './SellerPicker'
import { buildSuggestion } from './suggestions'
import { VariantComparison } from './VariantComparison'

const STATUS_CHIP_CLASSES: Record<string, string> = {
  accent: 'bg-accent-soft text-accent-soft-foreground',
  success: 'bg-success-soft text-success-soft-foreground',
  warning: 'bg-warning-soft text-warning-soft-foreground',
  neutral: 'bg-default-soft text-muted',
}

function StatusChip({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
        STATUS_CHIP_CLASSES[publicationStatusTone(status)]
      }`}
    >
      {publicationStatusLabel(status)}
    </span>
  )
}

export function PublicationEditor({
  publication,
  categories,
  products,
  sellers,
  groups,
  images,
  onChanged,
}: {
  publication: PublicationRead
  categories: CategoryRead[]
  products: ProductRead[]
  sellers: SellerRead[]
  groups: SellerGroupRead[]
  images: ImageAssetRead[]
  onChanged: () => Promise<void>
}) {
  const [name, setName] = useState(publication.name)
  const [description, setDescription] = useState(publication.description ?? '')
  const [productId, setProductId] = useState(
    publication.product_id ? String(publication.product_id) : '',
  )
  const [condition, setCondition] = useState(publication.condition ?? '')
  const [delivery, setDelivery] = useState(publication.delivery ?? '')
  const [pickup, setPickup] = useState(publication.pickup ?? '')
  const [payment, setPayment] = useState(publication.payment ?? '')
  const [tagsText, setTagsText] = useState(publication.tags.join(', '))
  const [sellerIds, setSellerIds] = useState<number[]>(publication.seller_ids)
  const [selectedImageIds, setSelectedImageIds] = useState<number[]>(
    publication.images.map((image) => image.image_id),
  )

  // Reinicia el borrador local cuando se abre otra publicación.
  useEffect(() => {
    setName(publication.name)
    setDescription(publication.description ?? '')
    setProductId(publication.product_id ? String(publication.product_id) : '')
    setCondition(publication.condition ?? '')
    setDelivery(publication.delivery ?? '')
    setPickup(publication.pickup ?? '')
    setPayment(publication.payment ?? '')
    setTagsText(publication.tags.join(', '))
    setSellerIds(publication.seller_ids)
    setSelectedImageIds(publication.images.map((image) => image.image_id))
  }, [publication])

  const selectedProduct = products.find((product) => product.id === Number(productId)) ?? null
  const selectedCategory =
    categories.find((category) => category.id === selectedProduct?.category_id) ?? null
  const selectedSellers = sellers.filter((seller) => sellerIds.includes(seller.id))
  const suggestion = buildSuggestion(selectedProduct, selectedCategory)

  const issuesQuery = useQuery({
    queryKey: ['publication-issues', publication.id, publication.updated_at],
    queryFn: () => getPublicationIssues(publication.id),
  })
  const issues = issuesQuery.data ?? []

  const saveMutation = useMutation({
    mutationFn: () => {
      const tags = tagsText
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
      return updatePublication(publication.id, {
        name: name.trim(),
        description: description.trim() || null,
        condition: condition.trim() || null,
        delivery: delivery.trim() || null,
        pickup: pickup.trim() || null,
        payment: payment.trim() || null,
        tags,
        seller_ids: sellerIds,
        ...(productId ? { product_id: Number(productId) } : {}),
        reason: 'Edición desde la pantalla de publicación',
      })
    },
    onSuccess: async () => {
      await onChanged()
    },
  })

  const imagesMutation = useMutation({
    mutationFn: () => assignPublicationImages(publication.id, { image_ids: selectedImageIds }),
    onSuccess: async () => {
      await onChanged()
    },
  })

  const statusMutation = useMutation({
    mutationFn: (status: 'en_revision' | 'lista_para_publicar') =>
      setPublicationStatus(publication.id, {
        status,
        reason:
          status === 'lista_para_publicar'
            ? 'Validación superada: lista para publicar'
            : 'Envío a revisión',
      }),
    onSuccess: async () => {
      await onChanged()
    },
  })

  const currentImageIds = publication.images.map((image) => image.image_id)
  const imagesDirty =
    [...selectedImageIds].sort((a, b) => a - b).join(',') !==
    [...currentImageIds].sort((a, b) => a - b).join(',')
  const canSave = name.trim() !== '' && !saveMutation.isPending
  const canMarkReady = issues.length === 0 && !issuesQuery.isPending

  return (
    <div className="flex flex-col gap-6">
      <Card className="gap-4 p-5">
        <Card.Header>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-foreground">
                <IconMegaphone className="size-5" />
              </span>
              <div className="flex flex-col gap-1">
                <Card.Title className="text-base font-semibold tracking-tight">
                  {publication.name}
                </Card.Title>
                <Card.Description>
                  Publicación #{publication.id} · {publication.versions.length} versión
                  {publication.versions.length === 1 ? '' : 'es'} guardada
                  {publication.versions.length === 1 ? '' : 's'} · Actualizada{' '}
                  {formatDateTime(publication.updated_at)}
                </Card.Description>
              </div>
            </div>
            <StatusChip status={publication.status} />
          </div>
        </Card.Header>
      </Card>

      <Card className="gap-4 p-5">
        <Card.Header className="flex-row items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-muted">
            <IconImage className="size-[18px]" />
          </span>
          <div className="flex flex-col gap-0.5">
            <Card.Title className="text-base font-semibold tracking-tight">
              Imágenes de la publicación
            </Card.Title>
            <Card.Description>
              Elegí imágenes de la biblioteca. Se conserva el original y la copia procesada limpia.
            </Card.Description>
          </div>
        </Card.Header>
        <Card.Content>
          <div className="flex flex-col gap-3">
            <ImagePicker
              images={images}
              selectedIds={selectedImageIds}
              onChange={setSelectedImageIds}
              isDisabled={imagesMutation.isPending}
            />
            {imagesMutation.error ? (
              <Alert status="danger">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>No se pudieron asignar las imágenes</Alert.Title>
                  <Alert.Description>{getErrorMessage(imagesMutation.error)}</Alert.Description>
                </Alert.Content>
              </Alert>
            ) : null}
            <div className="flex items-center justify-end">
              <Button
                variant="secondary"
                isDisabled={!imagesDirty || imagesMutation.isPending}
                onPress={() => void imagesMutation.mutateAsync().catch(() => undefined)}
              >
                {imagesMutation.isPending ? 'Asignando…' : 'Asignar imágenes'}
              </Button>
            </div>
          </div>
        </Card.Content>
      </Card>

      <Card className="gap-4 p-5">
        <Card.Header className="flex-row items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-muted">
            <IconFileText className="size-[18px]" />
          </span>
          <div className="flex flex-col gap-0.5">
            <Card.Title className="text-base font-semibold tracking-tight">
              Datos de la publicación
            </Card.Title>
            <Card.Description>
              Sugerencias editables armadas con datos reales del catálogo. La condición, la entrega
              y el pago los confirmás vos: no se inventan.
            </Card.Description>
          </div>
        </Card.Header>
        <Card.Content>
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="publication-product">Producto del catálogo</FieldLabel>
                <select
                  id="publication-product"
                  className={nativeSelectClassName}
                  value={productId}
                  onChange={(event) => setProductId(event.target.value)}
                >
                  <option value="">Seleccioná un producto…</option>
                  {products.map((product) => (
                    <option key={product.id} value={String(product.id)}>
                      {product.name} · {product.category_name}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted">
                  Categoría: {selectedCategory?.name ?? 'se deriva del producto seleccionado'}.
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="publication-name" isRequired>
                  Título
                </FieldLabel>
                <Input
                  id="publication-name"
                  value={name}
                  maxLength={200}
                  onChange={(event) => setName(event.target.value)}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-fit"
                  isDisabled={!suggestion.title}
                  onPress={() => setName(suggestion.title)}
                >
                  Usar título sugerido
                </Button>
              </div>
            </div>

            <TextField className="w-full" value={description} onChange={setDescription}>
              <Label>Descripción</Label>
              <TextArea rows={5} placeholder="Descripción editable de la publicación" />
            </TextField>
            <Button
              size="sm"
              variant="secondary"
              className="w-fit"
              isDisabled={!selectedProduct}
              onPress={() => setDescription(suggestion.description)}
            >
              Usar descripción sugerida
            </Button>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="publication-condition">Condición</FieldLabel>
                <Input
                  id="publication-condition"
                  value={condition}
                  maxLength={120}
                  placeholder="Ej.: Nuevo, usado con detalle… (confirmala vos)"
                  onChange={(event) => setCondition(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="publication-payment">Medios de pago</FieldLabel>
                <Input
                  id="publication-payment"
                  value={payment}
                  maxLength={120}
                  placeholder="Ej.: efectivo, transferencia…"
                  onChange={(event) => setPayment(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="publication-delivery">Entrega</FieldLabel>
                <Input
                  id="publication-delivery"
                  value={delivery}
                  maxLength={255}
                  placeholder="Ej.: envío a todo el país"
                  onChange={(event) => setDelivery(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="publication-pickup">Retiro</FieldLabel>
                <Input
                  id="publication-pickup"
                  value={pickup}
                  maxLength={255}
                  placeholder="Ej.: retiro en depósito con cita"
                  onChange={(event) => setPickup(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <FieldLabel htmlFor="publication-tags">Etiquetas (separadas por coma)</FieldLabel>
                <Input
                  id="publication-tags"
                  value={tagsText}
                  onChange={(event) => setTagsText(event.target.value)}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-fit"
                  isDisabled={suggestion.tags.length === 0}
                  onPress={() => setTagsText(suggestion.tags.join(', '))}
                >
                  Usar etiquetas sugeridas
                </Button>
              </div>
            </div>

            {saveMutation.error ? (
              <Alert status="danger">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>No se pudieron guardar los datos</Alert.Title>
                  <Alert.Description>{getErrorMessage(saveMutation.error)}</Alert.Description>
                </Alert.Content>
              </Alert>
            ) : null}
            <div className="flex items-center justify-end">
              <Button
                isDisabled={!canSave}
                onPress={() => void saveMutation.mutateAsync().catch(() => undefined)}
              >
                {saveMutation.isPending ? 'Guardando…' : 'Guardar datos'}
              </Button>
            </div>
          </div>
        </Card.Content>
      </Card>

      <Card className="gap-4 p-5">
        <Card.Header className="flex-row items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-muted">
            <IconUsers className="size-[18px]" />
          </span>
          <div className="flex flex-col gap-0.5">
            <Card.Title className="text-base font-semibold tracking-tight">Vendedores</Card.Title>
            <Card.Description>
              Selección múltiple individual o por grupo. El stock confirmado se toma de cada
              vendedor real.
            </Card.Description>
          </div>
        </Card.Header>
        <Card.Content>
          <SellerPicker
            sellers={sellers}
            groups={groups}
            selectedIds={sellerIds}
            onChange={setSellerIds}
            isDisabled={saveMutation.isPending}
          />
          <p className="mt-2 text-xs text-muted">
            Los vendedores seleccionados se guardan con “Guardar datos”.
          </p>
        </Card.Content>
      </Card>

      <Card className="gap-4 p-5">
        <Card.Header className="flex-row items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-muted">
            <IconLayers className="size-[18px]" />
          </span>
          <div className="flex flex-col gap-0.5">
            <Card.Title className="text-base font-semibold tracking-tight">
              Comparativa de variantes
            </Card.Title>
            <Card.Description>
              Precio y stock real por variante y vendedor, editables en línea con motivo auditado.
            </Card.Description>
          </div>
        </Card.Header>
        <Card.Content>
          <VariantComparison
            product={selectedProduct}
            sellers={selectedSellers}
            onChanged={onChanged}
          />
        </Card.Content>
      </Card>

      <Card className="gap-4 p-5">
        <Card.Header className="flex-row items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-muted">
            <IconShieldCheck className="size-[18px]" />
          </span>
          <div className="flex flex-col gap-0.5">
            <Card.Title className="text-base font-semibold tracking-tight">
              Validaciones para “Lista para publicar”
            </Card.Title>
            <Card.Description>
              Producto, vendedores, imágenes y disponibilidad confirmada. No se puede anunciar una
              variante sin stock real.
            </Card.Description>
          </div>
        </Card.Header>
        <Card.Content>
          <div className="flex flex-col gap-3">
            {issuesQuery.isPending ? <p className="text-sm text-muted">Validando…</p> : null}
            {issuesQuery.error ? (
              <Alert status="danger">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>No se pudo validar la publicación</Alert.Title>
                  <Alert.Description>{getErrorMessage(issuesQuery.error)}</Alert.Description>
                </Alert.Content>
              </Alert>
            ) : null}
            {issuesQuery.isSuccess && issues.length === 0 ? (
              <Alert status="success">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>Sin observaciones</Alert.Title>
                  <Alert.Description>
                    La publicación cumple las validaciones para marcarse lista.
                  </Alert.Description>
                </Alert.Content>
              </Alert>
            ) : null}
            {issues.length > 0 ? (
              <Alert status="warning">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>
                    {issues.length} observación{issues.length === 1 ? '' : 'es'} antes de publicar
                  </Alert.Title>
                  <Alert.Description>
                    <ul className="list-disc pl-4">
                      {issues.map((issue) => (
                        <li key={issue}>{issue}</li>
                      ))}
                    </ul>
                  </Alert.Description>
                </Alert.Content>
              </Alert>
            ) : null}

            {statusMutation.error ? (
              <Alert status="danger">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>No se pudo cambiar el estado</Alert.Title>
                  <Alert.Description>{getErrorMessage(statusMutation.error)}</Alert.Description>
                </Alert.Content>
              </Alert>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2">
              {publication.status === 'borrador' ? (
                <Button
                  isDisabled={statusMutation.isPending}
                  onPress={() =>
                    void statusMutation.mutateAsync('en_revision').catch(() => undefined)
                  }
                >
                  {statusMutation.isPending ? 'Guardando…' : 'Pasar a revisión'}
                </Button>
              ) : null}
              {publication.status === 'en_revision' ? (
                <Button
                  isDisabled={statusMutation.isPending || !canMarkReady}
                  onPress={() =>
                    void statusMutation.mutateAsync('lista_para_publicar').catch(() => undefined)
                  }
                >
                  {statusMutation.isPending ? 'Guardando…' : 'Marcar lista para publicar'}
                </Button>
              ) : null}
            </div>
          </div>
        </Card.Content>
      </Card>

      {publication.status === 'lista_para_publicar' ? (
        <Card className="gap-4 p-5">
          <Card.Header className="flex-row items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success-soft-foreground">
              <IconShieldCheck className="size-[18px]" />
            </span>
            <div className="flex flex-col gap-0.5">
              <Card.Title className="text-base font-semibold tracking-tight">
                Kit de publicación manual
              </Card.Title>
              <Card.Description>
                Copiá cada campo y seguí la checklist. Kova no publica ni envía nada
                automáticamente.
              </Card.Description>
            </div>
          </Card.Header>
          <Card.Content>
            <ManualKit
              publication={publication}
              product={selectedProduct}
              category={selectedCategory}
              sellers={selectedSellers}
            />
          </Card.Content>
        </Card>
      ) : null}
    </div>
  )
}
