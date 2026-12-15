'use client'

import { useEffect, useState } from 'react'
import { ActivityRow } from '@/components/activity-row'
import { Panel } from '@/components/home/panel'
import { api, type ActivityItem } from '@/lib/api'
import { tripPath } from '@/lib/routes'

/** Server-side activity feed: fetched on mount and re-fetched on focus. */
function useActivityFeed(limit = 6): ActivityItem[] {
  const [items, setItems] = useState<ActivityItem[]>([])
  useEffect(() => {
    let cancelled = false
    const load = () =>
      api
        .listActivity(limit)
        .then((res) => {
          if (!cancelled) setItems(res.items)
        })
        .catch(() => {
          // Keep whatever we have; the feed is not load-bearing.
        })
    void load()
    const onFocus = () => void load()
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      window.removeEventListener('focus', onFocus)
    }
  }, [limit])
  return items
}

/** The latest money moves across all the caller's trips. */
export function ActivityPanel({ currencyByTrip }: { currencyByTrip: Map<string, string> }) {
  const activity = useActivityFeed()
  return (
    <Panel id="activity-title" title="Recent activity">
      {/* ActivityRow draws its own rules between rows, as a boxed list wants. */}
      <ol>
        {activity.length === 0 && (
          <li className="px-3 py-3 text-sm text-muted-foreground">
            Nothing yet — activity from your trips shows up here.
          </li>
        )}
        {activity.map((item) => (
          <ActivityRow
            key={item.id}
            item={item}
            currencyCode={currencyByTrip.get(item.tripId)}
            subtitle={item.tripName}
            href={tripPath(item.tripId)}
          />
        ))}
      </ol>
    </Panel>
  )
}
