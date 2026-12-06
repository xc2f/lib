'use client'

import { ChevronDown, Sparkles } from 'lucide-react'
import * as React from 'react'

import { PrerequisiteChip } from '@/components/reader/PrerequisiteChip'
import { cn } from '@/lib/utils'
import type { AiSummary } from '@/types/cms'

interface AiSummaryCardProps {
  aiSummary?: AiSummary | null
}

export function AiSummaryCard({ aiSummary }: AiSummaryCardProps) {
  const [open, setOpen] = React.useState(true)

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
      className="my-6 overflow-hidden rounded-xl border border-border/80 bg-card/90 shadow-[0_1px_2px_rgba(0,0,0,0.025)] dark:bg-card/60"
    >
      {/* Header */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-muted/35"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary/80" strokeWidth={1.75} />
          <span className="text-[13px] font-semibold tracking-[-0.01em] text-foreground">
            导读
          </span>
          <span className="lib-meta-tag">AI Brief</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 text-muted-foreground transition-colors group-hover:text-foreground">
          <span className="text-[11px]">{open ? '收起' : '展开'}</span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 transition-transform duration-200',
              open && 'rotate-180',
            )}
            strokeWidth={1.75}
          />
        </div>
      </button>

      {/* Smooth collapsible body */}
      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          <div className="space-y-5 border-t border-border/60 px-5 pb-5 pt-4">
            {hasTldr && (
              <p className="text-[14.5px] leading-[1.82] tracking-[-0.005em] text-foreground/90">
                {aiSummary.tldr}
              </p>
            )}

            {prerequisites.length > 0 && (
              <div className={cn('space-y-2.5', hasTldr && 'border-t border-border/55 pt-4')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground/80">
                    前置知识
                  </span>
                  <span className="font-mono text-[10.5px] tabular-nums text-muted-foreground/60">
                    {String(prerequisites.length).padStart(2, '0')}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {prerequisites.map((item, idx) => (
                    <PrerequisiteChip key={item.id ?? `${item.text}-${idx}`} item={item} />
                  ))}
                </div>
              </div>
            )}

            {takeaways.length > 0 && (
              <div
                className={cn(
                  'space-y-3',
                  (hasTldr || prerequisites.length > 0) && 'border-t border-border/55 pt-4',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground/80">
                    核心要点
                  </span>
                  <span className="font-mono text-[10.5px] tabular-nums text-muted-foreground/60">
                    {String(takeaways.length).padStart(2, '0')}
                  </span>
                </div>

                <ol className="divide-y divide-border/45">
                  {takeaways.map((item, idx) => (
                    <li
                      key={item.id ?? idx}
                      className="grid grid-cols-[22px_minmax(0,1fr)] gap-3 py-2.5 first:pt-0.5 last:pb-0"
                    >
                      <span className="pt-[2px] font-mono text-[11px] font-medium tabular-nums text-primary/75">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="space-y-1">
                        {item.heading && (
                          <div className="text-[13.5px] font-medium leading-snug tracking-[-0.01em] text-foreground">
                            {item.heading}
                          </div>
                        )}
                        {item.detail && (
                          <p className="text-[12.5px] leading-[1.68] text-muted-foreground">
                            {item.detail}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="flex items-center justify-end border-t border-border/45 pt-3">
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
