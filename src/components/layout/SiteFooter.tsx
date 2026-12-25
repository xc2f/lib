import { Rss } from 'lucide-react'
import Link from 'next/link'

import { DOMAIN_LIST } from '@/lib/domains'

const FOOTER_SECTIONS = [
  { href: '/series', label: '专题' },
  { href: '/articles', label: '文章' },
  { href: '/glossary', label: '术语' },
] as const

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-border bg-muted/40 sm:mt-16 dark:bg-card/45">
      <div className="lib-container py-8 sm:py-9">
        {/* Top tier: brand wordmark & grouped navigation */}
        <div className="flex flex-col justify-between gap-4 pb-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              prefetch={false}
              className="font-serif text-[15px] font-semibold leading-none tracking-[-0.02em] text-foreground transition-opacity hover:opacity-80"
            >
              Lib{' '}
              <span className="relative -top-[0.115em] text-[0.88em]">文库</span>
            </Link>
            <span aria-hidden="true" className="h-3.5 w-px bg-border" />
            <span className="text-[12.5px] text-muted-foreground">
              双语技术阅读
            </span>
          </div>

          <nav
            aria-label="页脚导航"
            className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-muted-foreground sm:gap-x-5"
          >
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
            <span
              aria-hidden="true"
              className="hidden h-3 w-px bg-border sm:inline-block"
            />
            {FOOTER_SECTIONS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                className="transition-colors hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Bottom tier: editorial colophon & feed */}
        <div className="flex flex-col justify-between gap-4 border-t border-border/70 pt-5 sm:flex-row sm:items-end">
          <div className="space-y-1 text-[12px] leading-relaxed text-muted-foreground/85">
            <p>中文译文由 AI 辅助翻译，细节请以原文为准。</p>
            <p>
              收录内容版权归原作者或原机构所有，如有异议请
              <a
                href={`mailto:lib@xc2f.com?subject=${encodeURIComponent('Lib 文库内容版权与删除申请')}`}
                className="text-foreground/80 underline decoration-muted-foreground/45 underline-offset-[3px] transition-colors hover:text-foreground hover:decoration-foreground/70"
              >
                联系删除
              </a>
              。
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-4 text-[12px] text-muted-foreground">
            <a
              href="/rss.xml"
              className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
            >
              <Rss
                className="h-3.5 w-3.5 text-muted-foreground/75"
                strokeWidth={1.75}
              />
              <span>RSS 订阅</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
