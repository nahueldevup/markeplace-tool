import { Alert, Card, cn } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import {
  IconArrowRight,
  IconDashboard,
  IconImage,
  IconLayers,
  IconMegaphone,
  IconPackage,
  IconUsers,
} from '../components/icons'
import { PageHeader } from '../components/PageHeader'
import { LoadingCard, QueryErrorAlert } from '../components/QueryFeedback'
import { getOverview } from '../features/audit/api'
import { HealthPanel } from '../features/health/HealthPanel'
import type { OverviewRead } from '../lib/api/types'

export const Route = createFileRoute('/')({
  component: HomePage,
})

const TONES = {
  accent: 'bg-accent-soft text-accent-soft-foreground',
  success: 'bg-success-soft text-success-soft-foreground',
  warning: 'bg-warning-soft text-warning-soft-foreground',
  neutral: 'bg-default-soft text-foreground',
} as const

type OverviewMetric = { label: string; value: number }

function OverviewCard({
  title,
  icon,
  tone = 'accent',
  metrics,
  link,
}: {
  title: string
  icon: ReactNode
  tone?: keyof typeof TONES
  metrics: OverviewMetric[]
  link: { to: string; label: string }
}) {
  const [primary, ...rest] = metrics
  return (
    <Card className="h-full gap-4 p-5 transition-shadow hover:shadow-lg">
      <Card.Header className="flex-row items-center gap-3">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-2xl',
            TONES[tone],
          )}
        >
          {icon}
        </span>
        <Card.Title className="text-[15px] font-semibold tracking-tight">{title}</Card.Title>
      </Card.Header>
      <Card.Content className="gap-3">
        {primary ? (
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-medium text-muted">{primary.label}</span>
            <span className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
              {primary.value}
            </span>
          </div>
        ) : null}
        {rest.length > 0 ? (
          <dl className="flex flex-col divide-y divide-border/60 rounded-2xl border border-border/70 bg-surface-secondary/40 px-3">
            {rest.map((metric) => (
              <div key={metric.label} className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-xs text-muted">{metric.label}</dt>
                <dd className="text-sm font-semibold text-foreground tabular-nums">
                  {metric.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Card.Content>
      <Card.Footer className="mt-auto pt-1">
        <Link
          to={link.to}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-soft-foreground transition-colors hover:text-accent"
        >
          {link.label}
          <IconArrowRight className="size-4" />
        </Link>
      </Card.Footer>
    </Card>
  )
}

function OverviewCards({ overview }: { overview: OverviewRead }) {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <OverviewCard
          title="Catálogo"
          icon={<IconPackage className="size-5" />}
          tone="accent"
          metrics={[
            { label: 'Categorías', value: overview.categories },
            { label: 'Productos activos', value: overview.products_active },
            { label: 'Productos totales', value: overview.products_total },
            { label: 'Variantes activas', value: overview.variants_active },
            { label: 'Variantes totales', value: overview.variants_total },
          ]}
          link={{ to: '/catalogo', label: 'Ir al catálogo' }}
        />
        <OverviewCard
          title="Red comercial"
          icon={<IconUsers className="size-5" />}
          tone="neutral"
          metrics={[
            { label: 'Vendedores activos', value: overview.sellers_active },
            { label: 'Vendedores totales', value: overview.sellers_total },
            { label: 'Grupos', value: overview.groups },
            { label: 'Ubicaciones activas', value: overview.locations_active },
            { label: 'Ubicaciones totales', value: overview.locations_total },
          ]}
          link={{ to: '/vendedores', label: 'Ir a vendedores' }}
        />
        <OverviewCard
          title="Stock confirmado"
          icon={<IconLayers className="size-5" />}
          tone="success"
          metrics={[
            { label: 'Unidades confirmadas', value: overview.confirmed_units },
            { label: 'Registros de stock', value: overview.stock_records },
            {
              label: 'Variantes activas sin stock',
              value: overview.variants_without_confirmed_stock,
            },
          ]}
          link={{ to: '/stock', label: 'Ir al stock' }}
        />
        <OverviewCard
          title="Biblioteca de imágenes"
          icon={<IconImage className="size-5" />}
          tone="warning"
          metrics={[
            { label: 'Imágenes activas', value: overview.images_active },
            { label: 'Imágenes totales', value: overview.images_total },
            { label: 'Activas con advertencias', value: overview.images_with_warnings },
          ]}
          link={{ to: '/imagenes', label: 'Ir a imágenes' }}
        />
        <OverviewCard
          title="Publicaciones"
          icon={<IconMegaphone className="size-5" />}
          tone="accent"
          metrics={[
            { label: 'Publicaciones totales', value: overview.publications_total },
            { label: 'Listas para publicar', value: overview.publications_ready },
          ]}
          link={{ to: '/publicaciones', label: 'Ir a publicaciones' }}
        />
      </div>
      {overview.variants_without_confirmed_stock > 0 ? (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Variantes sin disponibilidad confirmada</Alert.Title>
            <Alert.Description>
              {overview.variants_without_confirmed_stock} variante
              {overview.variants_without_confirmed_stock === 1 ? '' : 's'} activa
              {overview.variants_without_confirmed_stock === 1 ? '' : 's'} no tiene
              {overview.variants_without_confirmed_stock === 1 ? '' : 'n'} stock confirmado por
              ningún vendedor. No deben anunciarse hasta confirmar disponibilidad.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
    </>
  )
}

function HomePage() {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['overview'],
    queryFn: getOverview,
  })

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-6" aria-labelledby="overview-title">
        <PageHeader
          title="Resumen comercial"
          description="Estado actual del catálogo, la red comercial y el stock confirmado. Todas las acciones quedan auditadas en la bitácora."
          icon={<IconDashboard className="size-6" />}
        />
        {isPending ? <LoadingCard label="Cargando resumen comercial…" /> : null}
        {isError ? (
          <QueryErrorAlert title="No se pudo cargar el resumen comercial" error={error} />
        ) : null}
        {data ? <OverviewCards overview={data} /> : null}
      </section>

      <HealthPanel />
    </div>
  )
}
