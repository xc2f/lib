'use client'

import { ChevronDown, Sparkles } from 'lucide-react'
import * as React from 'react'

import { InlineMarkdown } from '@/components/reader/InlineMarkdown'
import { PrerequisiteChip } from '@/components/reader/PrerequisiteChip'
import { cn } from '@/lib/utils'
import type { AiSummary } from '@/types/cms'

interface AiSummaryCardProps {
  aiSummary?: AiSummary | null
}

export function AiSummaryCard({ aiSummary }: AiSummaryCardProps) {
  const [open, setOpen] = React.useState(false)

  if (!aiSummary) return null

  const hasTldr = Boolean(aiSummary.tldr?.trim())
  const prerequisites = (aiSummary.prerequisites ?? []).filter((p) => p.text?.trim())
  const takeaways = (aiSummary.keyTakeaways ?? []).filter(
    (k) => k.heading?.trim() || k.detail?.trim(),
  )

  if (!hasTldr && prerequisites.length === 0 && takeaways.length === 0) {
    return null
  }

  return (
    <section
      aria-label="AI 核心导读"
      className="lib-plate mb-7 mt-4 overflow-hidden rounded-xl"
    >
      {/* Header */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/35 sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary/75" strokeWidth={1.75} />
          <span className="text-[13px] font-semibold tracking-[-0.01em] text-foreground">
            AI 导读
          </span>
        </div>

        <ChevronDown
          className={cn(
            'lib-print-hidden h-3.5 w-3.5 shrink-0 text-muted-foreground/75 transition-transform duration-200 group-hover:text-foreground',
            open && 'rotate-180',
          )}
          strokeWidth={1.75}
        />
      </button>

      {/* Smooth collapsible body */}
      <div
        className={cn(
          'lib-ai-summary-body grid transition-[grid-template-rows,opacity] duration-200 ease-out',
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          <div className="space-y-4 border-t border-border/70 px-4 pb-4 pt-3.5 sm:px-5">
            {hasTldr && (
              <p className="text-[14.5px] leading-[1.82] tracking-[-0.005em] text-foreground/90">
                <InlineMarkdown content={aiSummary.tldr!} inline />
              </p>
            )}

            {prerequisites.length > 0 && (
              <div className={cn('space-y-2', hasTldr && 'border-t border-border/60 pt-3.5')}>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground/85">
                    前置知识
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {prerequisites.map((item, idx) => (
                    <PrerequisiteChip
                      key={item.id ?? `${item.text}-${idx}`}
                      item={item}
                      className="bg-background/80 shadow-none dark:bg-background/45"
                    />
                  ))}
                </div>
              </div>
            )}

            {takeaways.length > 0 && (
              <div
                className={cn(
                  'space-y-2.5',
                  (hasTldr || prerequisites.length > 0) && 'border-t border-border/60 pt-3.5',
                )}
              >
                <div className="flex items-center">
                  <span className="text-xs font-medium text-muted-foreground/85">
                    核心要点
                  </span>
                </div>

                <ol className="space-y-3.5">
                  {takeaways.map((item, idx) => (
                    <li
                      key={item.id ?? idx}
                      className="grid grid-cols-[22px_minmax(0,1fr)] gap-3"
                    >
                      <span className="pt-[2px] font-mono text-[11px] font-medium tabular-nums text-primary/75">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="space-y-1">
                        {item.heading && (
                          <div className="text-[13.5px] font-medium leading-snug tracking-[-0.01em] text-foreground">
                            <InlineMarkdown content={item.heading} inline />
                          </div>
                        )}
                        {item.detail && (
                          <p className="text-[13px] leading-[1.7] text-muted-foreground">
                            <InlineMarkdown content={item.detail} inline />
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="flex items-center justify-end pt-1">
              <span className="text-[11px] text-muted-foreground/65">
                由 AI 提炼生成，仅供参考
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
