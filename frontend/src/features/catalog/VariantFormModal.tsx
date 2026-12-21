import { Alert, Button, Checkbox, Input, Label, TextArea } from '@heroui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { AppModal } from '../../components/AppModal'
import { FieldLabel, nativeSelectClassName } from '../../components/FormControls'
import { getErrorMessage } from '../../lib/api/errors'
import type {
  AttributeDefinition,
  CategoryRead,
  ProductRead,
  VariantRead,
} from '../../lib/api/types'
import { formatAttributeValue } from '../../lib/format'
import { createVariant, updateVariant } from './api'

function initialAttributeValues(
  definitions: AttributeDefinition[],
  variant?: VariantRead | null,
): Record<string, string> {
  const values: Record<string, string> = {}
  for (const definition of definitions) {
    const current = variant?.attributes?.[definition.key]
    if (current === undefined || current === null) {
      values[definition.key] = ''
    } else {
      values[definition.key] = formatAttributeValue(current)
    }
  }
  return values
}

function parseAttributes(
  definitions: AttributeDefinition[],
  rawValues: Record<string, string>,
): { attributes: Record<string, unknown>; errors: Record<string, string> } {
  const attributes: Record<string, unknown> = {}
  const errors: Record<string, string> = {}

  for (const definition of definitions) {
    const raw = (rawValues[definition.key] ?? '').trim()
    if (raw === '') {
      if (definition.required) {
        errors[definition.key] = `El atributo "${definition.label}" es obligatorio`
      }
      continue
    }

    if (definition.type === 'boolean') {
      if (raw === 'true') {
        attributes[definition.key] = true
      } else if (raw === 'false') {
        attributes[definition.key] = false
      } else {
        errors[definition.key] = `Elegí verdadero o falso para "${definition.label}"`
      }
    } else if (definition.type === 'number') {
      const numeric = Number(raw.replace(',', '.'))
      if (!Number.isFinite(numeric)) {
        errors[definition.key] = `El atributo "${definition.label}" debe ser un número`
      } else {
        attributes[definition.key] = numeric
      }
    } else if (definition.type === 'select') {
      if (!(definition.options ?? []).includes(raw)) {
        errors[definition.key] = `Elegí una opción válida para "${definition.label}"`
      } else {
        attributes[definition.key] = raw
      }
    } else {
      attributes[definition.key] = raw
    }
  }
  return { attributes, errors }
}

function parsePrice(rawPrice: string): { price: number | null; error?: string } {
  const cleaned = rawPrice.trim().replace(',', '.')
  if (!cleaned) {
    return { price: null }
  }
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return {
      price: null,
      error: 'Ingresá un precio válido, mayor o igual a 0 y con hasta 2 decimales',
    }
  }
  const price = Number(cleaned)
  if (!Number.isFinite(price)) {
    return { price: null, error: 'El precio no es válido' }
  }
  return { price }
}

export function VariantFormModal({
  isOpen,
  onOpenChange,
  product,
  category,
  variant,
  onSaved,
}: {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  product: ProductRead
  category: CategoryRead | undefined
  variant?: VariantRead | null
  onSaved?: (variant: VariantRead) => void
}) {
  const queryClient = useQueryClient()
  const definitions = useMemo(() => category?.attributes ?? [], [category])
  const [sku, setSku] = useState('')
  const [price, setPrice] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [reason, setReason] = useState('')
  const [attributeValues, setAttributeValues] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: async (payload: {
      sku: string | null
      attributes: Record<string, unknown>
      price: number | null
      isActive: boolean
      reason?: string
    }) => {
      if (variant) {
        return updateVariant(variant.id, {
          sku: payload.sku,
          attributes: payload.attributes,
          price: payload.price,
          is_active: payload.isActive,
          reason: payload.reason,
        })
      }
      return createVariant(product.id, {
        sku: payload.sku,
        attributes: payload.attributes,
        price: payload.price,
      })
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries()
      onSaved?.(saved)
      onOpenChange(false)
    },
  })

  const resetMutation = mutation.reset

  useEffect(() => {
    if (!isOpen) {
      return
    }
    setSku(variant?.sku ?? '')
    setPrice(variant?.price !== null && variant?.price !== undefined ? String(variant.price) : '')
    setIsActive(variant?.is_active ?? true)
    setReason('')
    setAttributeValues(initialAttributeValues(definitions, variant))
    setErrors({})
    setFormError(null)
    resetMutation()
  }, [isOpen, variant, definitions, resetMutation])

  const submitVariant = () => {
    const nextErrors: Record<string, string> = {}
    const { attributes, errors: attributeErrors } = parseAttributes(definitions, attributeValues)
    Object.assign(nextErrors, attributeErrors)
    const parsedPrice = parsePrice(price)
    if (parsedPrice.error) {
      nextErrors.price = parsedPrice.error
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      setFormError('Revisá los campos marcados antes de guardar.')
      return
    }
    setFormError(null)
    void mutation
      .mutateAsync({
        sku: sku.trim() || null,
        attributes,
        price: parsedPrice.price,
        isActive,
        reason: reason.trim() || undefined,
      })
      .catch(() => undefined)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    submitVariant()
  }

  return (
    <AppModal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={variant ? 'Editar variante' : 'Agregar variante'}
      description={
        category
          ? `Atributos definidos por la categoría "${category.name}".`
          : 'Cargando atributos de la categoría…'
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onPress={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onPress={submitVariant} isDisabled={mutation.isPending}>
            {mutation.isPending ? 'Guardando…' : variant ? 'Guardar variante' : 'Agregar variante'}
          </Button>
        </>
      }
    >
      <form id="variant-form" className="flex flex-col gap-4" onSubmit={handleSubmit}>
        {mutation.error || formError ? (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>No se pudo guardar la variante</Alert.Title>
              <Alert.Description>
                {mutation.error ? getErrorMessage(mutation.error) : formError}
              </Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor="variant-sku">SKU (opcional)</FieldLabel>
            <Input
              id="variant-sku"
              value={sku}
              onChange={(event) => setSku(event.target.value)}
              placeholder="Ej.: CAM-M-NEG"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor="variant-price">Precio</FieldLabel>
            <Input
              id="variant-price"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              placeholder="Ej.: 25999.90"
              inputMode="decimal"
            />
            {errors.price ? (
              <p className="text-sm text-danger" role="alert">
                {errors.price}
              </p>
            ) : null}
          </div>
        </div>

        {definitions.length > 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium">Atributos de la variante</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {definitions.map((definition) => {
                const fieldId = `variant-attribute-${definition.key}`
                const value = attributeValues[definition.key] ?? ''
                const error = errors[definition.key]
                const setValue = (next: string) =>
                  setAttributeValues((previous) => ({ ...previous, [definition.key]: next }))
                return (
                  <div key={definition.key} className="flex flex-col gap-1.5">
                    <FieldLabel htmlFor={fieldId} isRequired={definition.required}>
                      {definition.label}
                    </FieldLabel>
                    {definition.type === 'select' ? (
                      <select
                        id={fieldId}
                        className={nativeSelectClassName}
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                      >
                        <option value="">Seleccioná…</option>
                        {(definition.options ?? []).map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : definition.type === 'boolean' ? (
                      <select
                        id={fieldId}
                        className={nativeSelectClassName}
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                      >
                        <option value="">Sin especificar</option>
                        <option value="true">Sí</option>
                        <option value="false">No</option>
                      </select>
                    ) : (
                      <Input
                        id={fieldId}
                        type={definition.type === 'number' ? 'number' : 'text'}
                        step={definition.type === 'number' ? 'any' : undefined}
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                        placeholder={
                          definition.type === 'number'
                            ? 'Ej.: 1.5'
                            : `Ej.: ${definition.label.toLowerCase()}`
                        }
                      />
                    )}
                    {error ? (
                      <p className="text-sm text-danger" role="alert">
                        {error}
                      </p>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">
            La categoría de este producto no define atributos adicionales.
          </p>
        )}

        {variant ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-border p-4">
            <Checkbox
              id="variant-active"
              isSelected={isActive}
              onChange={(selected) => setIsActive(selected)}
            >
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                Variante activa (disponible para preparar publicaciones)
              </Checkbox.Content>
            </Checkbox>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="variant-reason">Motivo del cambio (opcional)</Label>
              <TextArea
                id="variant-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Queda registrado en la bitácora"
                rows={2}
              />
            </div>
          </div>
        ) : null}
      </form>
    </AppModal>
  )
}
