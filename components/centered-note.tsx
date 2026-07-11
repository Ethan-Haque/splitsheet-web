export function CenteredNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}
