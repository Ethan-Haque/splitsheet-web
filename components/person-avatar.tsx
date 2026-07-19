import { cn } from '@/lib/utils'
import type { ChartColor, Person } from '@/lib/expense-data'

export const CHART_BG: Record<ChartColor, string> = {
  1: 'bg-chart-1',
  2: 'bg-chart-2',
  3: 'bg-chart-3',
  4: 'bg-chart-4',
  5: 'bg-chart-5',
}

/** Ring in a member's palette color (live-editing indicators). */
export const CHART_RING: Record<ChartColor, string> = {
  1: 'ring-chart-1',
  2: 'ring-chart-2',
  3: 'ring-chart-3',
  4: 'ring-chart-4',
  5: 'ring-chart-5',
}

/** Stable palette color for a friend outside any trip (trips assign real ones). */
export function friendColor(id: string): ChartColor {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return ((hash % 5) + 1) as ChartColor
}

const SIZES = {
  sm: 'size-5 text-[10px]',
  md: 'size-7 text-xs',
  lg: 'size-9 text-sm',
} as const

export function PersonAvatar({
  person,
  size = 'md',
  faded = false,
  className,
}: {
  person: Person
  size?: keyof typeof SIZES
  faded?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        CHART_BG[person.color],
        SIZES[size],
        faded && 'opacity-25',
        className,
      )}
      title={person.name}
      aria-hidden
    >
      {person.name.slice(0, 1).toUpperCase()}
    </span>
  )
}
