'use client'

import { ArrowDownUp, Search, SlidersHorizontal, Users, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORIES, type Category, type Person } from '@/lib/expense-data'
import {
  isActiveFilter,
  type LedgerFilter,
  type LedgerSort,
} from '@/lib/ledger-filter'
import { buttonVariants } from '@/components/ui/button'
import { PersonAvatar } from '@/components/person-avatar'

const SORT_LABEL: Record<LedgerSort['key'], string> = {
  date: 'Date',
  amount: 'Amount',
  description: 'Description',
}

/**
 * Filter and sort controls above the ledger. Purely a view over the rows —
 * balances, budget and insights below stay computed from the full trip.
 */
export function LedgerFilterBar({
  people,
  filter,
  onFilterChange,
  sort,
  onSortChange,
  shown,
  total,
}: {
  people: Person[]
  filter: LedgerFilter
  onFilterChange: (next: LedgerFilter) => void
  sort: LedgerSort
  onSortChange: (next: LedgerSort) => void
  /** How many rows the current filter shows, and the ledger's full count. */
  shown: number
  total: number
}) {
  const active = isActiveFilter(filter)

  const togglePerson = (id: string) =>
    onFilterChange({
      ...filter,
      people: filter.people.includes(id)
        ? filter.people.filter((p) => p !== id)
        : [...filter.people, id],
    })

  const toggleCategory = (c: Category) =>
    onFilterChange({
      ...filter,
      categories: filter.categories.includes(c)
        ? filter.categories.filter((x) => x !== c)
        : [...filter.categories, c],
    })

  return (
    <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <label className="relative flex-1 sm:min-w-48">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          type="search"
          value={filter.text}
          onChange={(e) => onFilterChange({ ...filter, text: e.target.value })}
          placeholder="Search descriptions"
          aria-label="Search expense descriptions"
          className="h-9 w-full rounded-md border border-border bg-background pl-8 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring"
        />
      </label>

      <div className="flex items-center gap-1.5">
        <FilterMenu
          label="People"
          icon={<Users className="size-4" aria-hidden />}
          count={filter.people.length}
        >
          {people.map((p) => (
            <CheckRow
              key={p.id}
              checked={filter.people.includes(p.id)}
              onChange={() => togglePerson(p.id)}
            >
              <PersonAvatar person={p} size="sm" />
              <span className="truncate">{p.name}</span>
            </CheckRow>
          ))}
        </FilterMenu>

        <FilterMenu
          label="Category"
          icon={<SlidersHorizontal className="size-4" aria-hidden />}
          count={filter.categories.length}
        >
          {CATEGORIES.map((c) => (
            <CheckRow
              key={c}
              checked={filter.categories.includes(c)}
              onChange={() => toggleCategory(c)}
            >
              <span className="truncate">{c}</span>
            </CheckRow>
          ))}
        </FilterMenu>

        <FilterMenu
          label="Dates"
          icon={<ArrowDownUp className="size-4 rotate-90" aria-hidden />}
          count={(filter.from ? 1 : 0) + (filter.to ? 1 : 0)}
        >
          <div className="flex flex-col gap-2 p-1">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              From
              <input
                type="date"
                value={filter.from ?? ''}
                onChange={(e) =>
                  onFilterChange({ ...filter, from: e.target.value || undefined })
                }
                className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground outline-none focus:border-ring"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              To
              <input
                type="date"
                value={filter.to ?? ''}
                onChange={(e) =>
                  onFilterChange({ ...filter, to: e.target.value || undefined })
                }
                className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground outline-none focus:border-ring"
              />
            </label>
          </div>
        </FilterMenu>

        <SortMenu sort={sort} onSortChange={onSortChange} />
      </div>

      {active && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground sm:ml-auto">
          <span className="tabular-nums">
            {shown} of {total}
          </span>
          <button
            type="button"
            onClick={() => onFilterChange({ text: '', people: [], categories: [] })}
            className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-foreground transition-colors hover:bg-muted"
          >
            <X className="size-3" aria-hidden />
            Clear
          </button>
        </div>
      )}
    </div>
  )
}

/** A `<details>` popover trigger with a selected-count badge. */
function FilterMenu({
  label,
  icon,
  count,
  children,
}: {
  label: string
  icon: React.ReactNode
  count: number
  children: React.ReactNode
}) {
  return (
    <details className="relative">
      <summary
        className={cn(
          buttonVariants({ variant: 'outline', size: 'sm' }),
          'list-none gap-1.5 [&::-webkit-details-marker]:hidden',
          count > 0 && 'border-primary/50 text-foreground',
        )}
      >
        {icon}
        <span className="hidden sm:inline">{label}</span>
        {count > 0 && (
          <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
            {count}
          </span>
        )}
      </summary>
      <div className="absolute left-0 z-20 mt-1 flex max-h-64 w-52 flex-col gap-0.5 overflow-y-auto rounded-md border border-border bg-card p-1 shadow-lg">
        {children}
      </div>
    </details>
  )
}

function CheckRow({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: () => void
  children: React.ReactNode
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-foreground hover:bg-muted">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="size-3.5 shrink-0 accent-primary"
      />
      {children}
    </label>
  )
}

function SortMenu({
  sort,
  onSortChange,
}: {
  sort: LedgerSort
  onSortChange: (next: LedgerSort) => void
}) {
  return (
    <details className="relative">
      <summary
        className={cn(
          buttonVariants({ variant: 'outline', size: 'sm' }),
          'list-none gap-1.5 [&::-webkit-details-marker]:hidden',
        )}
        aria-label="Sort expenses"
      >
        <ArrowDownUp className="size-4" aria-hidden />
        <span className="hidden sm:inline">{SORT_LABEL[sort.key]}</span>
      </summary>
      <div className="absolute right-0 z-20 mt-1 flex w-44 flex-col gap-0.5 rounded-md border border-border bg-card p-1 shadow-lg">
        {(Object.keys(SORT_LABEL) as LedgerSort['key'][]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() =>
              onSortChange({
                key,
                // Re-selecting the active key flips direction; a new key starts descending.
                dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc',
              })
            }
            className={cn(
              'flex items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-muted',
              sort.key === key ? 'font-medium text-foreground' : 'text-muted-foreground',
            )}
          >
            {SORT_LABEL[key]}
            {sort.key === key && (
              <span className="text-xs text-muted-foreground">
                {sort.dir === 'desc' ? '↓' : '↑'}
              </span>
            )}
          </button>
        ))}
      </div>
    </details>
  )
}
