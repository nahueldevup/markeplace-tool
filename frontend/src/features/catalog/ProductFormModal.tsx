import { Alert, Button } from '@heroui/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { AppModal } from '../../components/AppModal'
import { FormSelect, FormTextArea, FormTextField } from '../../components/FormControls'
import { getErrorMessage } from '../../lib/api/errors'
import type { CategoryRead, ProductRead } from '../../lib/api/types'
import { createProduct, updateProduct } from './api'

const productFormSchema = z.object({
  categoryId: z.string().min(1, 'Seleccioná una categoría'),
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(200, 'Máximo 200 caracteres'),
  brand: z.string().max(255, 'Máximo 255 caracteres'),
  description: z.string().max(8000, 'Máximo 8000 caracteres'),
  notes: z.string().max(8000, 'Máximo 8000 caracteres'),
  reason: z.string().max(500, 'Máximo 500 caracteres'),
})

type ProductFormValues = z.infer<typeof productFormSchema>

export function ProductFormModal({
  isOpen,
  onOpenChange,
  categories,
  product,
  onSaved,
}: {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  categories: CategoryRead[]
  product?: ProductRead | null
  onSaved?: (product: ProductRead) => void
}) {
  const queryClient = useQueryClient()
  const { control, handleSubmit, reset } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      categoryId: '',
      name: '',
      brand: '',
      description: '',
      notes: '',
      reason: '',
    },
  })

  const mutation = useMutation({
    mutationFn: async (values: ProductFormValues) => {
      const payload = {
        category_id: Number(values.categoryId),
        name: values.name,
        brand: values.brand.trim() || null,
        description: values.description.trim() || null,
        notes: values.notes.trim() || null,
        reason: values.reason.trim() || undefined,
      }
      return product ? updateProduct(product.id, payload) : createProduct(payload)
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
    resetMutation()
    reset({
      categoryId: product
        ? String(product.category_id)
        : categories[0]
          ? String(categories[0].id)
          : '',
      name: product?.name ?? '',
      brand: product?.brand ?? '',
      description: product?.description ?? '',
      notes: product?.notes ?? '',
      reason: '',
    })
  }, [isOpen, product, categories, reset, resetMutation])

  const onValid = (values: ProductFormValues) => {
    void mutation.mutateAsync(values).catch(() => undefined)
  }

  const categoryOptions = [
    { value: '', label: categories.length > 0 ? 'Seleccioná una categoría…' : 'Sin categorías' },
    ...categories.map((category) => ({ value: String(category.id), label: category.name })),
  ]

  return (
    <AppModal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={product ? 'Editar producto' : 'Nuevo producto'}
      description="Los datos base del producto; las variantes se agregan en el detalle."
      footer={
        <>
          <Button variant="secondary" onPress={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onPress={() => void handleSubmit(onValid)()} isDisabled={mutation.isPending}>
            {mutation.isPending ? 'Guardando…' : 'Guardar producto'}
          </Button>
        </>
      }
    >
      <form id="product-form" className="flex flex-col gap-4" onSubmit={handleSubmit(onValid)}>
        {mutation.error ? (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>No se pudo guardar el producto</Alert.Title>
              <Alert.Description>{getErrorMessage(mutation.error)}</Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}

        <FormSelect
          control={control}
          name="categoryId"
          label="Categoría"
          options={categoryOptions}
          isRequired
        />
        <FormTextField
          control={control}
          name="name"
          label="Nombre del producto"
          placeholder="Ej.: Campera impermeable"
          isRequired
        />
        <FormTextField control={control} name="brand" label="Marca" placeholder="Opcional" />
        <FormTextArea
          control={control}
          name="description"
          label="Descripción"
          placeholder="Descripción de referencia del producto"
        />
        <FormTextArea
          control={control}
          name="notes"
          label="Notas internas"
          placeholder="Observaciones para el equipo (no se publican)"
        />
        <FormTextArea
          control={control}
          name="reason"
          label="Motivo del cambio (opcional)"
          placeholder="Queda registrado en la bitácora"
          rows={2}
        />
      </form>
    </AppModal>
  )
}
