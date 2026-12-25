import Link from 'next/link'

import { DOMAIN_LIST } from '@/lib/domains'

export function SiteFooter() {
  return (
    <footer className="mt-6 border-t border-border/60 sm:mt-8">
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
                prefetch={false}
                className="transition-colors hover:text-foreground"
              >
                {domain.label}
              </Link>
            ))}
            <Link
              href="/glossary"
              prefetch={false}
              className="transition-colors hover:text-foreground"
            >
              术语
            </Link>
            <a
              href="/rss.xml"
              className="transition-colors hover:text-foreground"
            >
              RSS
            </a>
          </div>
        </div>

        <div className="space-y-1 text-[11.5px] leading-relaxed text-muted-foreground/75">
          <p>中文译文由 AI 辅助翻译，细节请以原文为准。</p>
          <p>
            收录内容版权归原作者或原机构所有，如有异议请
            <a
              href={`mailto:lib@xc2f.com?subject=${encodeURIComponent('Lib 文库内容版权与删除申请')}`}
              className="underline decoration-border underline-offset-[3px] transition-colors hover:text-foreground hover:decoration-foreground/60"
            >
              联系删除
            </a>
            。
          </p>
        </div>
      </div>
    </footer>
  )
}
