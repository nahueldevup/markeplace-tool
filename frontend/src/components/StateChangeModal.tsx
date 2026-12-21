import { Alert, Button, TextArea } from '@heroui/react'
import { useState } from 'react'
import { getErrorMessage } from '../lib/api/errors'
import { AppModal } from './AppModal'
import { FieldLabel } from './FormControls'

export function StateChangeModal({
  isOpen,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  error,
  isPending,
  destructive = false,
}: {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  title: string
  description: string
  confirmLabel: string
  onConfirm: (reason?: string) => Promise<unknown>
  error?: unknown
  isPending: boolean
  destructive?: boolean
}) {
  const [reason, setReason] = useState('')

  const handleConfirm = async () => {
    try {
      await onConfirm(reason.trim() || undefined)
      setReason('')
      onOpenChange(false)
    } catch {
      // El error se muestra en la alerta del modal; se mantiene abierto para reintentar.
    }
  }

  return (
    <AppModal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setReason('')
        }
        onOpenChange(open)
      }}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onPress={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            onPress={handleConfirm}
            isDisabled={isPending}
          >
            {isPending ? 'Guardando…' : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error ? (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>No se pudo completar la acción</Alert.Title>
              <Alert.Description>{getErrorMessage(error)}</Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor="state-change-reason">Motivo (opcional)</FieldLabel>
          <TextArea
            id="state-change-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Ej.: deja de operar temporalmente, corrección de catálogo…"
            rows={3}
          />
        </div>
      </div>
    </AppModal>
  )
}
