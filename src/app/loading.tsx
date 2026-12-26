export default function Loading() {
  return (
    <div
      aria-busy="true"
      aria-label="页面加载中"
      className="lib-container pb-4 pt-10 animate-pulse sm:pb-6 sm:pt-12"
    >
      <div className="space-y-3 border-b border-border/70 pb-7">
        <div className="h-3 w-20 rounded bg-muted/70" />
        <div className="h-8 w-48 rounded-md bg-muted/75" />
        <div className="h-4 w-full max-w-md rounded bg-muted/55" />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-3 rounded-xl border border-border/60 bg-card/50 p-5"
          >
            <div className="h-3 w-16 rounded bg-muted/65" />
            <div className="h-5 w-4/5 rounded bg-muted/75" />
            <div className="space-y-2 pt-1">
              <div className="h-3.5 w-full rounded bg-muted/50" />
              <div className="h-3.5 w-2/3 rounded bg-muted/50" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
