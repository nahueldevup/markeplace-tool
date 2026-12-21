import type { ReactNode } from 'react'

export function SectionHeader({
  id,
  title,
  description,
  actions,
  icon,
}: {
  id?: string
  title: string
  description?: ReactNode
  actions?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div className="flex items-start gap-3">
        {icon ? (
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-surface text-muted shadow-surface">
            {icon}
          </span>
        ) : null}
        <div className="flex flex-col gap-1">
          <h3 id={id} className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
            {title}
          </h3>
          {description ? (
            <p className="max-w-3xl text-sm leading-relaxed text-muted">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}
