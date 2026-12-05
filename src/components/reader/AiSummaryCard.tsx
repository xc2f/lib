'use client'

import { ChevronDown } from 'lucide-react'
import * as React from 'react'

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
      className="my-6 overflow-hidden rounded-xl bg-muted/45"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-muted/70"
      >
        <div className="flex items-baseline gap-2">
          <span className="text-xs font-medium text-foreground">导读</span>
          <span className="text-[11px] text-muted-foreground">
            由 AI 生成，仅供参考
          </span>
        </div>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 text-muted-foreground transition-transform duration-150',
            open && 'rotate-180',
          )}
        />
      </button>

      {open && (
        <div className="space-y-4 px-5 pb-5 pt-1 text-sm">
          {hasTldr && (
            <p className="leading-[1.75] text-foreground/90">{aiSummary.tldr}</p>
          )}

          {prerequisites.length > 0 && (
            <div className="flex flex-wrap items-baseline gap-2 text-xs">
              <span className="font-medium text-muted-foreground">前置知识</span>
              {prerequisites.map((item, idx) => (
                <span
                  key={item.id ?? idx}
                  className="rounded-md bg-background/80 px-2 py-0.5 text-foreground/85"
                >
                  {item.text}
                </span>
              ))}
            </div>
          )}

          {takeaways.length > 0 && (
            <div className="space-y-2.5 pt-1">
              <div className="text-xs font-medium text-muted-foreground">
                要点
              </div>
              <ul className="space-y-2.5 border-l border-border pl-4">
                {takeaways.map((item, idx) => (
                  <li key={item.id ?? idx} className="space-y-0.5">
                    <div className="text-[13.5px] font-medium text-foreground">
                      {item.heading}
                    </div>
                    {item.detail && (
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {item.detail}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
