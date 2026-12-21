import { Alert, Card, Chip, Spinner } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { IconDatabase, IconServer, IconShieldCheck } from '../../components/icons'
import { SectionHeader } from '../../components/SectionHeader'
import { type ComponentStatus, fetchHealth } from './api'

const STATUS_LABEL = {
  ok: 'Operativo',
  error: 'Con error',
  unavailable: 'No disponible',
} as const

const STATUS_COLOR = {
  ok: 'success',
  error: 'danger',
  unavailable: 'warning',
} as const

function StatusCard({
  title,
  icon,
  description,
  component,
}: {
  title: string
  icon: ReactNode
  description: string
  component: ComponentStatus
}) {
  return (
    <Card className="h-full gap-3 p-4">
      <Card.Header className="flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-muted">
            {icon}
          </span>
          <Card.Title className="text-sm font-semibold tracking-tight">{title}</Card.Title>
        </div>
        <Chip color={STATUS_COLOR[component.status]} size="sm" variant="soft">
          {STATUS_LABEL[component.status]}
        </Chip>
      </Card.Header>
      <Card.Content className="gap-1 pt-0.5">
        <p className="text-xs text-muted">{description}</p>
        <p className="text-sm font-medium text-foreground">
          {component.detail ?? 'Sin detalle informado'}
        </p>
      </Card.Content>
    </Card>
  )
}

export function HealthPanel() {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
  })

  return (
    <section className="flex flex-col gap-4" aria-labelledby="health-title">
      <SectionHeader
        id="health-title"
        title="Estado del sistema"
        description="Verificación en vivo de la API, PostgreSQL y el procesamiento de imágenes."
        icon={<IconServer className="size-[18px]" />}
      />

      {isPending ? (
        <Card className="p-4">
          <Card.Content>
            <div className="flex items-center gap-3 py-1">
              <Spinner size="sm" />
              <span className="text-sm text-muted">Consultando estado del sistema…</span>
            </div>
          </Card.Content>
        </Card>
      ) : null}

      {isError ? (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>No se pudo consultar la API</Alert.Title>
            <Alert.Description>
              {error.message}. Verificá que el backend esté corriendo en http://localhost:8000.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      {data ? (
        <>
          {data.status === 'degraded' ? (
            <Alert status="warning">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>Servicio degradado</Alert.Title>
                <Alert.Description>
                  La API está activa pero una de sus dependencias críticas presenta errores.
                </Alert.Description>
              </Alert.Content>
            </Alert>
          ) : null}
          <div className="grid gap-4 md:grid-cols-3">
            <StatusCard
              title="API"
              icon={<IconServer className="size-4" />}
              description={`${data.service} · versión ${data.version}`}
              component={{ status: 'ok', detail: `Estado general: ${data.status}` }}
            />
            <StatusCard
              title="PostgreSQL"
              icon={<IconDatabase className="size-4" />}
              description="Base de datos principal"
              component={data.database}
            />
            <StatusCard
              title="ExifTool"
              icon={<IconShieldCheck className="size-4" />}
              description="Limpieza verificable de metadatos de imágenes"
              component={data.exiftool}
            />
          </div>
        </>
      ) : null}
    </section>
  )
}
