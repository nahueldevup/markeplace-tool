import { Alert, Button, Checkbox, Input, Label } from '@heroui/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { AppModal } from '../../components/AppModal'
import {
  FieldLabel,
  FormTextArea,
  FormTextField,
  nativeSelectClassName,
} from '../../components/FormControls'
import { getErrorMessage } from '../../lib/api/errors'
import type { AttributeDefinition, CategoryRead } from '../../lib/api/types'
import { formatAttributeType, parseOptionsText } from '../../lib/format'
import { createCategory, updateCategory } from './api'

const attributeFormSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, 'Ingresá la clave')
      .regex(/^[a-z][a-z0-9_]*$/, 'Usá minúsculas, números y guion bajo (ej.: color_principal)'),
    label: z.string().trim().min(1, 'Ingresá la etiqueta').max(80, 'Máximo 80 caracteres'),
    type: z.enum(['text', 'number', 'select', 'boolean']),
    required: z.boolean(),
    optionsText: z.string(),
  })
  .superRefine((value, ctx) => {
    if (value.type === 'select' && parseOptionsText(value.optionsText).length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['optionsText'],
        message: 'Agregá al menos una opción separada por coma',
      })
    }
    if (value.type !== 'select' && value.optionsText.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['optionsText'],
        message: 'Solo el tipo selección admite opciones',
      })
    }
  })

const categoryFormSchema = z
  .object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(120, 'Máximo 120 caracteres'),
    description: z.string().max(4000, 'Máximo 4000 caracteres'),
    attributes: z.array(attributeFormSchema).max(100, 'Máximo 100 atributos'),
    reason: z.string().max(500, 'Máximo 500 caracteres'),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>()
    value.attributes.forEach((attribute, index) => {
      if (!attribute.key) {
        return
      }
      if (seen.has(attribute.key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['attributes', index, 'key'],
          message: 'La clave está repetida',
        })
      }
      seen.add(attribute.key)
    })
  })

type CategoryFormValues = z.infer<typeof categoryFormSchema>

const EMPTY_VALUES: CategoryFormValues = {
  name: '',
  description: '',
  attributes: [],
  reason: '',
}

function toFormValues(category: CategoryRead): CategoryFormValues {
  return {
    name: category.name,
    description: category.description ?? '',
    attributes: category.attributes.map((attribute) => ({
      key: attribute.key,
      label: attribute.label,
      type: attribute.type,
      required: attribute.required,
      optionsText: (attribute.options ?? []).join(', '),
    })),
    reason: '',
  }
}

export function CategoryFormModal({
  isOpen,
  onOpenChange,
  category,
  onSaved,
}: {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  category?: CategoryRead | null
  onSaved?: (category: CategoryRead) => void
}) {
  const queryClient = useQueryClient()
  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: EMPTY_VALUES,
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'attributes' })
  const watchedAttributes = useWatch({ control, name: 'attributes' }) ?? []

  const mutation = useMutation({
    mutationFn: async (values: CategoryFormValues) => {
      const attributes: AttributeDefinition[] = values.attributes.map((attribute) => ({
        key: attribute.key,
        label: attribute.label,
        type: attribute.type,
        required: attribute.required,
        options: attribute.type === 'select' ? parseOptionsText(attribute.optionsText) : [],
      }))
      const payload = {
        name: values.name,
        description: values.description.trim() || null,
        attributes,
        reason: values.reason.trim() || undefined,
      }
      return category ? updateCategory(category.id, payload) : createCategory(payload)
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
    reset(category ? toFormValues(category) : EMPTY_VALUES)
  }, [isOpen, category, reset, resetMutation])

  const onValid = (values: CategoryFormValues) => {
    void mutation.mutateAsync(values).catch(() => undefined)
  }

  return (
    <AppModal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={category ? 'Editar categoría' : 'Nueva categoría'}
      description="Los atributos son dinámicos: definen qué datos pide cada variante de esta categoría."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onPress={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onPress={() => void handleSubmit(onValid)()} isDisabled={mutation.isPending}>
            {mutation.isPending ? 'Guardando…' : 'Guardar categoría'}
          </Button>
        </>
      }
    >
      <form id="category-form" className="flex flex-col gap-4" onSubmit={handleSubmit(onValid)}>
        {mutation.error ? (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>No se pudo guardar la categoría</Alert.Title>
              <Alert.Description>{getErrorMessage(mutation.error)}</Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}

        <FormTextField
          control={control}
          name="name"
          label="Nombre"
          placeholder="Ej.: Indumentaria"
          isRequired
        />
        <FormTextArea
          control={control}
          name="description"
          label="Descripción"
          placeholder="Opcional: para qué sirve esta categoría"
        />

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Atributos de la categoría</p>
              <p className="text-xs text-muted">
                Podés agregar tantos como necesites (talle, color, material, medidas…).
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onPress={() =>
                append({ key: '', label: '', type: 'text', required: false, optionsText: '' })
              }
            >
              Agregar atributo
            </Button>
          </div>

          {fields.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted">
              Sin atributos: las variantes de esta categoría no pedirán datos adicionales.
            </p>
          ) : null}

          {fields.map((fieldItem, index) => {
            const currentType = watchedAttributes[index]?.type ?? fieldItem.type
            const typeField = register(`attributes.${index}.type`)
            const fieldErrors = errors.attributes?.[index]
            return (
              <div
                key={fieldItem.id}
                className="flex flex-col gap-3 rounded-2xl border border-border bg-background-secondary/50 p-4"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormTextField
                    control={control}
                    name={`attributes.${index}.key`}
                    label="Clave"
                    placeholder="Ej.: color_principal"
                    isRequired
                  />
                  <FormTextField
                    control={control}
                    name={`attributes.${index}.label`}
                    label="Etiqueta visible"
                    placeholder="Ej.: Color principal"
                    isRequired
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel htmlFor={`attribute-type-${index}`} isRequired>
                      Tipo
                    </FieldLabel>
                    <select
                      id={`attribute-type-${index}`}
                      className={nativeSelectClassName}
                      {...typeField}
                      onChange={(event) => {
                        typeField.onChange(event)
                        if (event.target.value !== 'select') {
                          setValue(`attributes.${index}.optionsText`, '')
                        }
                      }}
                    >
                      <option value="text">Texto</option>
                      <option value="number">Número</option>
                      <option value="select">Lista de opciones</option>
                      <option value="boolean">Verdadero / falso</option>
                    </select>
                    {fieldErrors?.type?.message ? (
                      <p className="text-sm text-danger" role="alert">
                        {fieldErrors.type.message}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 pb-2">
                    <Controller
                      control={control}
                      name={`attributes.${index}.required`}
                      render={({ field }) => (
                        <Checkbox
                          id={`attribute-required-${index}`}
                          isSelected={field.value}
                          onChange={(selected) => field.onChange(selected)}
                        >
                          <Checkbox.Content>
                            <Checkbox.Control>
                              <Checkbox.Indicator />
                            </Checkbox.Control>
                            Obligatorio
                          </Checkbox.Content>
                        </Checkbox>
                      )}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="danger-soft"
                      onPress={() => remove(index)}
                    >
                      Quitar
                    </Button>
                  </div>
                </div>
                {currentType === 'select' ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`attribute-options-${index}`}>
                      Opciones (separadas por coma)
                    </Label>
                    <Input
                      id={`attribute-options-${index}`}
                      placeholder="Ej.: Rojo, Azul, Negro"
                      {...register(`attributes.${index}.optionsText` as const)}
                    />
                    {errors.attributes?.[index]?.optionsText?.message ? (
                      <p className="text-sm text-danger" role="alert">
                        {errors.attributes[index]?.optionsText?.message}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                <p className="text-xs text-muted">
                  Tipo seleccionado: {formatAttributeType(currentType)}
                </p>
              </div>
            )
          })}
        </div>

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
