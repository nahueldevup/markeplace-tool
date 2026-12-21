import { Alert, Card, cn, Spinner } from '@heroui/react'
import type { ReactNode } from 'react'
import { getErrorMessage } from '../lib/api/errors'
import { IconInbox } from './icons'

export function LoadingCard({ label }: { label: string }) {
  return (
    <Card className="p-4">
      <Card.Content>
        <div className="flex items-center gap-3 py-1">
          <Spinner size="sm" />
          <span className="text-sm text-muted">{label}</span>
        </div>
      </Card.Content>
    </Card>
  )
}

export function QueryErrorAlert({ title, error }: { title: string; error: unknown }) {
  return (
    <Alert status="danger">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        <Alert.Description>{getErrorMessage(error)}</Alert.Description>
      </Alert.Content>
    </Alert>
  )
}

export function EmptyState({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-surface/60 px-6 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-2xl bg-surface-secondary text-muted">
        {icon ?? <IconInbox className="size-5" />}
      </span>
      <p className="max-w-md text-sm leading-relaxed text-muted">{children}</p>
    </div>
  )
}

export function EntityStatusChip({
  isActive,
  activeLabel = 'Activo',
  inactiveLabel = 'Archivado',
}: {
  isActive: boolean
  activeLabel?: string
  inactiveLabel?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        isActive ? 'bg-success-soft text-success-soft-foreground' : 'bg-default-soft text-muted',
      )}
    >
      <span
        aria-hidden="true"
        className={cn('size-1.5 rounded-full', isActive ? 'bg-success' : 'bg-muted')}
      />
      {isActive ? activeLabel : inactiveLabel}
    </span>
  )
}
