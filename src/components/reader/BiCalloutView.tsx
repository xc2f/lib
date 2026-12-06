'use client'

import * as React from 'react'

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
    if (mode === 'interlinear') {
      setExpanded(false)
    }
  }, [mode])

  const config = VARIANT_CONFIG[variant] ?? VARIANT_CONFIG.note
  const showEn = hasEn && (mode === 'interlinear' || expanded)

  return (
    <aside
      className={cn(
        'group my-6 rounded-r-md border border-border/70 border-l-2 bg-muted/25 px-4 py-3 text-[15px] leading-relaxed',
        config.borderClass,
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground/80">
          {config.label}
        </span>
        {mode === 'zh' && hasEn && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            title={expanded ? '收起英文原文' : '展开英文原文'}
            className={cn(
              'font-mono text-[10px] transition-colors',
              expanded
                ? 'text-primary opacity-100'
                : 'text-muted-foreground opacity-60 hover:text-primary sm:opacity-0 sm:group-hover:opacity-100',
            )}
          >
            {expanded ? '收起 EN' : 'EN'}
          </button>
        )}
      </div>

      <div className="text-foreground/90">{zhNode}</div>

      {hasEn && enNode && (
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            showEn ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div className="mt-2.5 border-t border-border/50 pt-2.5 text-[13.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              {enNode}
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
