import { Alert, Button } from '@heroui/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { AppModal } from '../../components/AppModal'
import { FormCheckbox, FormTextArea, FormTextField } from '../../components/FormControls'
import { getErrorMessage } from '../../lib/api/errors'
import type { LocationRead } from '../../lib/api/types'
import { createLocation, updateLocation } from './api'

const locationFormSchema = z.object({
  label: z.string().trim().min(1, 'El nombre es obligatorio').max(120, 'Máximo 120 caracteres'),
  address_line: z.string().max(255, 'Máximo 255 caracteres'),
  city: z.string().max(4000, 'Máximo 4000 caracteres'),
  region: z.string().max(4000, 'Máximo 4000 caracteres'),
  country: z.string().max(4000, 'Máximo 4000 caracteres'),
  postal_code: z.string().max(255, 'Máximo 255 caracteres'),
  notes: z.string().max(8000, 'Máximo 8000 caracteres'),
  isActive: z.boolean(),
  reason: z.string().max(500, 'Máximo 500 caracteres'),
})

type LocationFormValues = z.infer<typeof locationFormSchema>

const EMPTY_VALUES: LocationFormValues = {
  label: '',
  address_line: '',
  city: '',
  region: '',
  country: '',
  postal_code: '',
  notes: '',
  isActive: true,
  reason: '',
}

export function LocationFormModal({
  isOpen,
  onOpenChange,
  sellerId,
  location,
  onSaved,
}: {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  sellerId: number
  location?: LocationRead | null
  onSaved?: (location: LocationRead) => void
}) {
  const queryClient = useQueryClient()
  const { control, handleSubmit, reset } = useForm<LocationFormValues>({
    resolver: zodResolver(locationFormSchema),
    defaultValues: EMPTY_VALUES,
  })

  const mutation = useMutation({
    mutationFn: async (values: LocationFormValues) => {
      const basePayload = {
        label: values.label,
        address_line: values.address_line.trim() || null,
        city: values.city.trim() || null,
        region: values.region.trim() || null,
        country: values.country.trim() || null,
        postal_code: values.postal_code.trim() || null,
        notes: values.notes.trim() || null,
        reason: values.reason.trim() || undefined,
      }
      if (!location) {
        return createLocation(sellerId, basePayload)
      }
      return updateLocation(location.id, { ...basePayload, is_active: values.isActive })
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
      location
        ? {
            label: location.label,
            address_line: location.address_line ?? '',
            city: location.city ?? '',
            region: location.region ?? '',
            country: location.country ?? '',
            postal_code: location.postal_code ?? '',
            notes: location.notes ?? '',
            isActive: location.is_active,
            reason: '',
          }
        : EMPTY_VALUES,
    )
  }, [isOpen, location, reset, resetMutation])

  const onValid = (values: LocationFormValues) => {
    void mutation.mutateAsync(values).catch(() => undefined)
  }

  return (
    <AppModal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={location ? 'Editar ubicación' : 'Nueva ubicación'}
      description="Depósito, punto de retiro o local asociado al vendedor."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onPress={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onPress={() => void handleSubmit(onValid)()} isDisabled={mutation.isPending}>
            {mutation.isPending ? 'Guardando…' : 'Guardar ubicación'}
          </Button>
        </>
      }
    >
      <form id="location-form" className="flex flex-col gap-4" onSubmit={handleSubmit(onValid)}>
        {mutation.error ? (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>No se pudo guardar la ubicación</Alert.Title>
              <Alert.Description>{getErrorMessage(mutation.error)}</Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}

        <FormTextField
          control={control}
          name="label"
          label="Nombre de la ubicación"
          placeholder="Ej.: Depósito central"
          isRequired
        />
        <FormTextField
          control={control}
          name="address_line"
          label="Dirección"
          placeholder="Calle, número, piso"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormTextField control={control} name="city" label="Ciudad" placeholder="Opcional" />
          <FormTextField
            control={control}
            name="region"
            label="Provincia / región"
            placeholder="Opcional"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormTextField control={control} name="country" label="País" placeholder="Opcional" />
          <FormTextField
            control={control}
            name="postal_code"
            label="Código postal"
            placeholder="Opcional"
          />
        </div>
        <FormTextArea
          control={control}
          name="notes"
          label="Notas"
          placeholder="Horarios, referencias para retiro, etc."
        />
        {location ? (
          <FormCheckbox
            control={control}
            name="isActive"
            label="Ubicación activa"
            description="Las ubicaciones archivadas se conservan para la bitácora pero no se ofrecen."
          />
        ) : null}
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
