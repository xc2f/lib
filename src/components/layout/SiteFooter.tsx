import Link from 'next/link'

import { DOMAIN_LIST } from '@/lib/domains'

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border/60">
      <div className="lib-container space-y-3 py-8 text-xs text-muted-foreground">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <span className="font-medium text-foreground/80">Lib 文库</span>
            <span className="text-border">·</span>
            <span>双语技术阅读</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            {DOMAIN_LIST.map((domain) => (
              <Link
                key={domain.value}
                href={`/topics/${domain.value}`}
                className="transition-colors hover:text-foreground"
              >
                {domain.label}
              </Link>
            ))}
            <Link href="/glossary" className="transition-colors hover:text-foreground">
              术语库
            </Link>
          </div>
        </div>

        <p className="text-[11.5px] text-muted-foreground/75">
          注：文章导读由 AI 生成，正文由 AI 翻译，如有出入请以英文原文为准。
        </p>
      </div>
    </footer>
  )
}
