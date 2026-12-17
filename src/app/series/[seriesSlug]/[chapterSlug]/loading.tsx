export default function SeriesChapterLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="章节加载中"
      className="lib-container pb-24 pt-6 animate-pulse xl:pb-10"
    >
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,720px)_minmax(180px,1fr)] xl:gap-12">
        <aside className="hidden lg:block">
          <div className="space-y-3 pt-1">
            <div className="h-4 w-32 rounded bg-muted/70" />
            <div className="space-y-2.5 pt-2">
              {Array.from({ length: 7 }).map((_, idx) => (
                <div key={idx} className="h-3.5 w-4/5 rounded bg-muted/50" />
              ))}
            </div>
          </div>
        </aside>

        <div className="mx-auto w-full min-w-0 max-w-[760px] lg:mx-0 lg:max-w-none">
          <div className="space-y-3.5 border-b border-border/70 pb-6">
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-24 rounded bg-muted/65" />
              <div className="h-3.5 w-14 rounded bg-muted/50" />
            </div>
            <div className="h-8 w-4/5 rounded-md bg-muted/80" />
            <div className="h-4 w-2/3 rounded bg-muted/55" />
          </div>

          <div className="mt-7 space-y-5">
            <div className="space-y-2.5">
              <div className="h-4 w-full rounded bg-muted/55" />
              <div className="h-4 w-11/12 rounded bg-muted/55" />
              <div className="h-4 w-4/5 rounded bg-muted/55" />
            </div>
            <div className="h-28 w-full rounded-xl bg-muted/45" />
            <div className="space-y-2.5 pt-2">
              <div className="h-6 w-2/5 rounded bg-muted/70" />
              <div className="h-4 w-full rounded bg-muted/55" />
              <div className="h-4 w-5/6 rounded bg-muted/55" />
            </div>
          </div>
        </div>

        <aside className="hidden xl:block">
          <div className="space-y-3 pt-1">
            <div className="h-3.5 w-16 rounded bg-muted/65" />
            <div className="space-y-2.5 pt-1">
              <div className="h-3.5 w-4/5 rounded bg-muted/50" />
              <div className="h-3.5 w-3/5 rounded bg-muted/50" />
              <div className="h-3.5 w-3/4 rounded bg-muted/50" />
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
