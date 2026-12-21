import { Alert, Button, Checkbox } from '@heroui/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { AppModal } from '../../components/AppModal'
import { FormTextArea, FormTextField } from '../../components/FormControls'
import { getErrorMessage } from '../../lib/api/errors'
import type { SellerGroupRead, SellerRead } from '../../lib/api/types'
import { createGroup, updateGroup } from './api'

const groupFormSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(120, 'Máximo 120 caracteres'),
  description: z.string().max(4000, 'Máximo 4000 caracteres'),
  sellerIds: z.array(z.number()),
  reason: z.string().max(500, 'Máximo 500 caracteres'),
})

type GroupFormValues = z.infer<typeof groupFormSchema>

const EMPTY_VALUES: GroupFormValues = {
  name: '',
  description: '',
  sellerIds: [],
  reason: '',
}

export function GroupFormModal({
  isOpen,
  onOpenChange,
  group,
  sellers,
  onSaved,
}: {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  group?: SellerGroupRead | null
  sellers: SellerRead[]
  onSaved?: (group: SellerGroupRead) => void
}) {
  const queryClient = useQueryClient()
  const { control, handleSubmit, reset } = useForm<GroupFormValues>({
    resolver: zodResolver(groupFormSchema),
    defaultValues: EMPTY_VALUES,
  })

  const mutation = useMutation({
    mutationFn: async (values: GroupFormValues) => {
      const payload = {
        name: values.name,
        description: values.description.trim() || null,
        seller_ids: values.sellerIds,
        reason: values.reason.trim() || undefined,
      }
      return group ? updateGroup(group.id, payload) : createGroup(payload)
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
      group
        ? {
            name: group.name,
            description: group.description ?? '',
            sellerIds: group.sellers.map((seller) => seller.id),
            reason: '',
          }
        : EMPTY_VALUES,
    )
  }, [isOpen, group, reset, resetMutation])

  const onValid = (values: GroupFormValues) => {
    void mutation.mutateAsync(values).catch(() => undefined)
  }

  return (
    <AppModal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={group ? 'Editar grupo' : 'Nuevo grupo'}
      description="Los grupos son configurables y se usan para organizar la red comercial."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onPress={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onPress={() => void handleSubmit(onValid)()} isDisabled={mutation.isPending}>
            {mutation.isPending ? 'Guardando…' : 'Guardar grupo'}
          </Button>
        </>
      }
    >
      <form id="group-form" className="flex flex-col gap-4" onSubmit={handleSubmit(onValid)}>
        {mutation.error ? (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>No se pudo guardar el grupo</Alert.Title>
              <Alert.Description>{getErrorMessage(mutation.error)}</Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}

        <FormTextField
          control={control}
          name="name"
          label="Nombre del grupo"
          placeholder="Ej.: Zona norte"
          isRequired
        />
        <FormTextArea
          control={control}
          name="description"
          label="Descripción"
          placeholder="Opcional: alcance o criterio del grupo"
        />

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Integrantes</p>
          {sellers.length === 0 ? (
            <p className="text-sm text-muted">Todavía no hay vendedores cargados.</p>
          ) : (
            <Controller
              control={control}
              name="sellerIds"
              render={({ field }) => (
                <div className="grid gap-2 sm:grid-cols-2">
                  {sellers.map((seller) => {
                    const selected = field.value.includes(seller.id)
                    return (
                      <Checkbox
                        key={seller.id}
                        id={`group-seller-${seller.id}`}
                        isSelected={selected}
                        onChange={(checked) => {
                          field.onChange(
                            checked
                              ? [...field.value, seller.id]
                              : field.value.filter((id) => id !== seller.id),
                          )
                        }}
                      >
                        <Checkbox.Content>
                          <Checkbox.Control>
                            <Checkbox.Indicator />
                          </Checkbox.Control>
                          {seller.name}
                          {seller.is_active ? '' : ' (archivado)'}
                        </Checkbox.Content>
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
