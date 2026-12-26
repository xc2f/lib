export default function SeriesDetailLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="专题加载中"
      className="lib-container pb-4 pt-10 animate-pulse sm:pb-6"
    >
      <div className="grid grid-cols-1 gap-6 border-b border-border/70 pb-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-center lg:gap-10">
        <div className="min-w-0 space-y-4">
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

        <div className="hidden aspect-[16/10] w-full rounded-xl bg-muted/55 lg:block" />
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-12">
        <aside className="space-y-4">
          <div className="space-y-1.5">
            <div className="h-3 w-16 rounded bg-muted/55" />
            <div className="h-5 w-24 rounded bg-muted/70" />
          </div>
          <div className="hidden space-y-2 lg:block">
            <div className="h-4 w-28 rounded bg-muted/45" />
            <div className="h-4 w-32 rounded bg-muted/45" />
            <div className="h-4 w-24 rounded bg-muted/45" />
          </div>
        </aside>

        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between border-b border-border/70 pb-2.5">
            <div className="h-4 w-20 rounded bg-muted/70" />
            <div className="h-3.5 w-10 rounded bg-muted/50" />
          </div>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-start gap-4 border-b border-border/50 py-3.5"
            >
              <div className="mt-1 h-3.5 w-5 shrink-0 rounded bg-muted/50" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <div className="h-4 w-2/5 rounded bg-muted/65" />
                  <div className="h-3.5 w-12 rounded bg-muted/45" />
                </div>
                <div className="h-3.5 w-4/5 rounded bg-muted/40" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
