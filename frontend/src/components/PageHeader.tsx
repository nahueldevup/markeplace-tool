import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  actions,
  icon,
}: {
  title: string
  description?: string
  actions?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="flex items-start gap-4">
        {icon ? (
          <span className="mt-0.5 hidden size-12 shrink-0 items-center justify-center rounded-2xl border border-accent/15 bg-accent-soft text-accent-soft-foreground sm:flex">
            {icon}
          </span>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px] sm:leading-tight">
            {title}
          </h2>
          {description ? (
            <p className="max-w-2xl text-sm leading-relaxed text-muted">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
      ) : null}
    </div>
  )
}
