import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
        404
      </p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
        页面未找到
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        你要访问的文章、章节或专题不存在，或尚未正式发布。
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link
          href="/"
          className="rounded-lg bg-foreground px-4 py-2 text-xs font-medium text-background hover:opacity-90"
        >
          返回文库首页
        </Link>
        <Link
          href="/series"
          className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground hover:bg-accent"
        >
          浏览专题系列
        </Link>
      </div>
    </div>
  )
}
