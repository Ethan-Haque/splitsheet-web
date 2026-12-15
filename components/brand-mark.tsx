import { Table2 } from 'lucide-react'

/** The Splitsheet logo tile and wordmark, as the app's top bars show it. */
export function BrandMark() {
  return (
    <span className="flex items-center gap-2">
      <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Table2 className="size-5" aria-hidden />
      </span>
      <span className="text-base font-semibold tracking-tight text-foreground">Splitsheet</span>
    </span>
  )
}
