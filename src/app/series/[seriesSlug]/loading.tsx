export default function SeriesDetailLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="专题加载中"
      className="lib-container py-10 animate-pulse"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-12 lg:gap-y-10">
        <div className="min-w-0 space-y-8">
          <div className="space-y-4 border-b border-border/70 pb-8">
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-10 rounded bg-muted/65" />
              <div className="h-3.5 w-14 rounded bg-muted/65" />
              <div className="h-3.5 w-20 rounded bg-muted/50" />
            </div>
            <div className="h-9 w-3/4 rounded-md bg-muted/80" />
            <div className="space-y-2">
              <div className="h-4 w-full max-w-xl rounded bg-muted/55" />
              <div className="h-4 w-2/3 max-w-md rounded bg-muted/55" />
            </div>
            <div className="pt-1">
              <div className="h-9 w-32 rounded-lg bg-muted/70" />
            </div>
          </div>

          <div className="space-y-3">
            <div className="h-4 w-28 rounded bg-muted/65" />
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-4 border-b border-border/50 py-3.5"
              >
                <div className="h-4 w-3/5 rounded bg-muted/65" />
                <div className="h-3.5 w-14 rounded bg-muted/45" />
              </div>
            ))}
          </div>
        </div>

        <aside className="hidden lg:block">
          <div className="space-y-5">
            <div className="aspect-[16/10] w-full rounded-xl bg-muted/55" />
            <div className="space-y-2.5">
              <div className="h-3.5 w-20 rounded bg-muted/65" />
              <div className="flex flex-wrap gap-2">
                <div className="h-7 w-24 rounded-md bg-muted/50" />
                <div className="h-7 w-20 rounded-md bg-muted/50" />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
