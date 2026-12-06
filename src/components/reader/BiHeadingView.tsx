'use client'

import { Hash } from 'lucide-react'
import * as React from 'react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'
import type { HeadingLevel } from '@/types/cms'

interface BiHeadingViewProps {
  level: HeadingLevel
  zh: string
  en?: string | null
  zhNode?: React.ReactNode
  enNode?: React.ReactNode
  anchor: string
}

export function BiHeadingView({ level, zh, en, zhNode, enNode, anchor }: BiHeadingViewProps) {
  const { mode } = useBilingualMode()
  const [pinned, setPinned] = React.useState(false)
  const [hovered, setHovered] = React.useState(false)

  const Tag = level === 'h4' ? 'h4' : level === 'h3' ? 'h3' : 'h2'

  const sizeClass =
    level === 'h2'
      ? 'mt-12 mb-4 pb-2 border-b border-border/70 text-[1.45rem] font-semibold tracking-tight'
      : level === 'h3'
        ? 'mt-9 mb-3 text-[1.2rem] font-semibold tracking-tight'
        : 'mt-7 mb-2 text-[1.05rem] font-semibold'

  const showEn = Boolean(en) && (mode === 'interlinear' || pinned || hovered)
  const plainZh = stripInlineMarkdown(zh)

  return (
    <div id={anchor} className="group scroll-mt-24">
      <Tag className={cn('relative flex items-baseline gap-2 text-foreground', sizeClass)}>
        <span>{zhNode ?? zh}</span>
        <a
          href={`#${anchor}`}
          aria-label={`跳转到章节 ${plainZh}`}
          className="inline-flex items-center text-muted-foreground/0 transition-colors hover:text-primary group-hover:text-muted-foreground/60"
        >
          <Hash className="h-4 w-4" />
        </a>
        {mode === 'zh' && en && (
          <button
            type="button"
            onClick={() => setPinned((v) => !v)}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={cn(
              'ml-auto rounded border px-1.5 py-0.5 font-mono text-[10px] font-normal tracking-wider transition-all',
              pinned
                ? 'border-primary/50 bg-primary/10 text-primary opacity-100'
                : 'border-border/70 bg-muted/50 text-muted-foreground opacity-0 hover:text-primary group-hover:opacity-100',
            )}
          >
            EN
          </button>
        )}
      </Tag>
      {showEn && en && (
        <p className="-mt-2 mb-4 font-sans text-sm font-normal text-zinc-500 dark:text-zinc-400">
          {enNode ?? en}
        </p>
      )}
    </div>
  )
}
