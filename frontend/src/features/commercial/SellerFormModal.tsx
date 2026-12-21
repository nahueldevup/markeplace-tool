import { Alert, Button, Checkbox, Description } from '@heroui/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { AppModal } from '../../components/AppModal'
import { FormTextArea, FormTextField } from '../../components/FormControls'
import { getErrorMessage } from '../../lib/api/errors'
import type { SellerGroupRead, SellerRead } from '../../lib/api/types'
import { createSeller, updateSeller } from './api'

const sellerFormSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(120, 'Máximo 120 caracteres'),
  contact_name: z.string().max(255, 'Máximo 255 caracteres'),
  phone: z.string().max(255, 'Máximo 255 caracteres'),
  email: z
    .string()
    .trim()
    .max(255, 'Máximo 255 caracteres')
    .refine(
      (value) => value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      'Ingresá un email válido',
    ),
  notes: z.string().max(8000, 'Máximo 8000 caracteres'),
  groupIds: z.array(z.number()),
  reason: z.string().max(500, 'Máximo 500 caracteres'),
})

type SellerFormValues = z.infer<typeof sellerFormSchema>

const EMPTY_VALUES: SellerFormValues = {
  name: '',
  contact_name: '',
  phone: '',
  email: '',
  notes: '',
  groupIds: [],
  reason: '',
}

export function SellerFormModal({
  isOpen,
  onOpenChange,
  seller,
  groups,
  onSaved,
}: {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  seller?: SellerRead | null
  groups: SellerGroupRead[]
  onSaved?: (seller: SellerRead) => void
}) {
  const queryClient = useQueryClient()
  const { control, handleSubmit, reset } = useForm<SellerFormValues>({
    resolver: zodResolver(sellerFormSchema),
    defaultValues: EMPTY_VALUES,
  })

  const mutation = useMutation({
    mutationFn: async (values: SellerFormValues) => {
      const payload = {
        name: values.name,
        contact_name: values.contact_name.trim() || null,
        phone: values.phone.trim() || null,
        email: values.email.trim() || null,
        notes: values.notes.trim() || null,
        group_ids: values.groupIds,
        reason: values.reason.trim() || undefined,
      }
      return seller ? updateSeller(seller.id, payload) : createSeller(payload)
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
    reset(
      seller
        ? {
            name: seller.name,
            contact_name: seller.contact_name ?? '',
            phone: seller.phone ?? '',
            email: seller.email ?? '',
            notes: seller.notes ?? '',
            groupIds: seller.groups.map((group) => group.id),
            reason: '',
          }
        : EMPTY_VALUES,
    )
  }, [isOpen, seller, reset, resetMutation])

  const onValid = (values: SellerFormValues) => {
    void mutation.mutateAsync(values).catch(() => undefined)
  }

  return (
    <AppModal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={seller ? 'Editar vendedor' : 'Nuevo vendedor'}
      description="Datos de contacto y pertenencia a grupos. La membresía se puede gestionar desde acá o desde cada grupo."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onPress={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onPress={() => void handleSubmit(onValid)()} isDisabled={mutation.isPending}>
            {mutation.isPending ? 'Guardando…' : 'Guardar vendedor'}
          </Button>
        </>
      }
    >
      <form id="seller-form" className="flex flex-col gap-4" onSubmit={handleSubmit(onValid)}>
        {mutation.error ? (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>No se pudo guardar el vendedor</Alert.Title>
              <Alert.Description>{getErrorMessage(mutation.error)}</Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}

        <FormTextField
          control={control}
          name="name"
          label="Nombre o razón social"
          placeholder="Ej.: Ana Pérez"
          isRequired
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormTextField
            control={control}
            name="contact_name"
            label="Persona de contacto"
            placeholder="Opcional"
          />
          <FormTextField
            control={control}
            name="phone"
            label="Teléfono"
            placeholder="Opcional"
            type="tel"
          />
        </div>
        <FormTextField
          control={control}
          name="email"
          label="Email"
          placeholder="Opcional"
          type="email"
        />
        <FormTextArea
          control={control}
          name="notes"
          label="Notas internas"
          placeholder="Observaciones sobre el vendedor"
        />

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Grupos</p>
          {groups.length === 0 ? (
            <p className="text-sm text-muted">
              Todavía no hay grupos creados. Podés crearlos más tarde y asignar vendedores.
            </p>
          ) : (
            <Controller
              control={control}
              name="groupIds"
              render={({ field }) => (
                <div className="grid gap-2 sm:grid-cols-2">
                  {groups.map((group) => {
                    const selected = field.value.includes(group.id)
                    return (
                      <Checkbox
                        key={group.id}
                        id={`seller-group-${group.id}`}
                        isSelected={selected}
                        onChange={(checked) => {
                          field.onChange(
                            checked
                              ? [...field.value, group.id]
                              : field.value.filter((id) => id !== group.id),
                          )
                        }}
                      >
                        <Checkbox.Content>
                          <Checkbox.Control>
                            <Checkbox.Indicator />
                          </Checkbox.Control>
                          {group.name}
                        </Checkbox.Content>
                        {group.description ? <Description>{group.description}</Description> : null}
                      </Checkbox>
                    )
                  })}
                </div>
              )}
            />
          )}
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
