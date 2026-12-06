import { Loader2 } from "lucide-react"

export function RouteLoader() {
  return (
    <div className="flex h-[50vh] items-center justify-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="size-7 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Memuat halaman...</p>
      </div>
    </div>
  )
}
