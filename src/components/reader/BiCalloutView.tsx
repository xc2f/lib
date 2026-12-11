'use client'

import * as React from 'react'
import { Languages } from 'lucide-react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { cn } from '@/lib/utils'
import type { CalloutVariant } from '@/types/cms'

interface BiCalloutViewProps {
  variant: CalloutVariant
  zhNode: React.ReactNode
  enNode?: React.ReactNode
  hasEn: boolean
}

const VARIANT_CONFIG: Record<
  CalloutVariant,
  { label: string; borderClass: string }
> = {
  note: {
    label: '提示',
    borderClass: 'border-l-primary',
  },
  warning: {
    label: '注意',
    borderClass: 'border-l-amber-500',
  },
  translator: {
    label: '译者按',
    borderClass: 'border-l-foreground/60',
  },
}

export function BiCalloutView({
  variant,
  zhNode,
  enNode,
  hasEn,
}: BiCalloutViewProps) {
  const { mode } = useBilingualMode()
  const [expanded, setExpanded] = React.useState(false)

  React.useEffect(() => {
    if (mode !== 'zh') {
      setExpanded(false)
    }
  }, [mode])

  const config = VARIANT_CONFIG[variant] ?? VARIANT_CONFIG.note
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showSecondary = englishFirst
    ? mode === 'en-zh' || (mode === 'en' && expanded)
    : mode === 'zh-en' || (mode === 'zh' && expanded)

  return (
    <aside
      className={cn(
        'group my-7 rounded-r-md border-y border-r border-border/60 border-l-2 bg-muted/20 px-4 py-3.5 text-[15px] leading-[1.85]',
        config.borderClass,
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground/80">
          {config.label}
        </span>
        {(mode === 'zh' || mode === 'en') && hasEn && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? '收起中文' : mode === 'en' ? '展开中文' : '展开英文原文'}
            title={expanded ? '收起中文' : mode === 'en' ? '展开中文' : '展开英文原文'}
            className={cn(
              'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
              expanded
                ? 'text-primary opacity-100'
                : 'text-muted-foreground opacity-60 hover:text-primary sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100',
            )}
          >
            <Languages aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        )}
      </div>

      {englishFirst && enNode && (
        <div className={cn(
          'mb-1',
          'text-[15px] leading-[1.85] text-foreground/90 [&_.bi-prose]:text-foreground [&_.bi-prose_p]:text-foreground',
        )}>
          {enNode}
        </div>
      )}

      {!englishFirst && (
        <div className={cn(
          englishFirst
            ? 'mt-3 border-t border-border/50 pt-2.5 text-[13.5px] leading-relaxed text-muted-foreground [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground'
            : 'text-foreground/90',
        )}>
          {zhNode}
        </div>
      )}

      {enNode && (
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            showSecondary ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div className={cn(
            'mt-1 border-t border-border/50 pt-2.5 text-[13.5px] leading-relaxed text-muted-foreground [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground',
              englishFirst
                ? '[&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:text-muted-foreground'
                : '',
            )}>
              {englishFirst ? zhNode : enNode}
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
