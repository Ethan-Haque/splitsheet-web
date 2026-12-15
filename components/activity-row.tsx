import { TransitionLink as NextLink } from '@/components/transition-link'
import type { ActivityItem } from '@/lib/api'
import { formatMoney, type ChartColor } from '@/lib/expense-data'
import { activityLine } from '@/lib/history'
import { PersonAvatar } from '@/components/person-avatar'

/** One line of an activity feed: the dashboard's and a trip's side panel. */
export function ActivityRow({
  item,
  currencyCode,
  subtitle,
  href,
}: {
  item: ActivityItem
  currencyCode?: string
  subtitle?: string
  href?: string
}) {
  const { action, detail } = activityLine(item)
  const body = (
    <>
      <PersonAvatar
        person={{
          id: item.id,
          name: item.actorName,
          color: (item.actorColor ?? 1) as ChartColor,
        }}
        size="sm"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-foreground">
          <span className="font-medium">{item.actorName}</span>{' '}
          <span className="text-muted-foreground">{action}</span>
          {detail && (
            <>
              {' '}
              <span className="text-foreground">{detail}</span>
            </>
          )}
        </p>
        {subtitle && (
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {item.amount != null && (
        <span className="shrink-0 font-mono text-sm tabular-nums text-foreground">
          {formatMoney(item.amount, currencyCode)}
        </span>
      )}
    </>
  )
  return (
    <li className="border-b border-border last:border-b-0">
      {href ? (
        <NextLink
          href={href}
          className="flex items-start gap-3 px-3 py-3 transition-colors hover:bg-muted/60 focus:outline-none focus-visible:bg-muted/60"
        >
          {body}
        </NextLink>
      ) : (
        <div className="flex items-start gap-3 px-3 py-3">{body}</div>
      )}
    </li>
  )
}
