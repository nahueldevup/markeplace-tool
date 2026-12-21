import { cn } from '@heroui/react'
import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react'

export function TableCard({
  children,
  minWidthClass = 'min-w-[760px]',
  className,
}: {
  children: ReactNode
  minWidthClass?: string
  className?: string
}) {
  return (
    <div className={cn('overflow-hidden rounded-3xl bg-surface shadow-surface', className)}>
      <div className="overflow-x-auto">
        <table className={cn('w-full border-collapse text-left text-sm', minWidthClass)}>
          {children}
        </table>
      </div>
    </div>
  )
}

export function TableHead({ children }: { children: ReactNode }) {
  return (
    <thead className="bg-surface-secondary/70 text-[11px] tracking-[0.08em] text-muted uppercase">
      <tr>{children}</tr>
    </thead>
  )
}

export function TableHeaderCell({
  children,
  className,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn('px-4 py-3 font-semibold whitespace-nowrap', className)}
      {...props}
    >
      {children}
    </th>
  )
}

export function TableBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-border/60">{children}</tbody>
}

export function TableRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <tr className={cn('align-middle transition-colors hover:bg-surface-secondary/40', className)}>
      {children}
    </tr>
  )
}

export function TableCell({
  children,
  className,
  ...props
}: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td className={cn('px-4 py-3.5 align-middle', className)} {...props}>
      {children}
    </td>
  )
}
