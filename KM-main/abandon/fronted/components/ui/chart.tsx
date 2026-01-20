'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

type ContainerProps = React.HTMLAttributes<HTMLDivElement>

export function ChartContainer({ className, children, ...props }: ContainerProps) {
  return (
    <div
      className={cn(
        'relative rounded-lg border bg-card text-card-foreground shadow-sm',
        'p-2',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

type TooltipItem = {
  name?: React.ReactNode
  value?: React.ReactNode
  color?: string
}

interface ChartTooltipContentProps {
  label?: React.ReactNode
  items?: TooltipItem[]
}

export function ChartTooltipContent({ label, items }: ChartTooltipContentProps) {
  if (!items || items.length === 0) return null
  return (
    <div className={cn('rounded-md border bg-popover px-3 py-2 text-popover-foreground shadow-md')}> 
      {label ? <div className="mb-1 text-xs text-muted-foreground">{label}</div> : null}
      <div className="flex flex-col gap-1">
        {items.map((it, i) => (
          <div key={i} className="flex items-center justify-between gap-6 text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-sm" style={{ backgroundColor: String(it.color || '#888') }} />
              <span className="text-muted-foreground">{it.name}</span>
            </div>
            <div className="tabular-nums">{it.value}</div>
          </div>
        ))}
      </div>
    </div>
  )
}