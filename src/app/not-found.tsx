import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
        404
      </p>
      <h1 className="mt-2 font-serif text-[28px] font-semibold tracking-[-0.02em] text-foreground">
        页面未找到
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        你要访问的文章、章节或专题不存在，或尚未正式发布。
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link
          href="/"
          className="rounded-lg bg-foreground px-4 py-2 text-xs font-medium text-background shadow-[0_1px_2px_rgba(28,24,18,0.2)] transition-opacity hover:opacity-90"
        >
          返回文库首页
        </Link>
        <Link
          href="/series"
          className="lib-surface lib-surface-interactive rounded-lg px-4 py-2 text-xs font-medium text-foreground"
        >
          浏览专题
        </Link>
      </div>
    </div>
  )
}
