import { DIFFICULTY_META } from '@/lib/domains'
import { cn } from '@/lib/utils'
import type { DifficultyLevel } from '@/types/cms'

interface DifficultyIndicatorProps {
  level: DifficultyLevel
  className?: string
}

const LEVEL_BARS: Record<DifficultyLevel, number> = {
  beginner: 1,
  intermediate: 2,
  deep: 3,
}

export function DifficultyIndicator({ level, className }: DifficultyIndicatorProps) {
  const filled = LEVEL_BARS[level] ?? 2
  const meta = DIFFICULTY_META[level]

  return (
    <span
      title={`阅读难度：${meta.label} (${meta.enLabel})`}
      className={cn(
        'inline-flex items-center gap-1.5 text-xs',
        level === 'deep' ? 'text-foreground/90 font-medium' : 'text-muted-foreground',
        className,
      )}
    >
      <svg
        width="12"
        height="10"
        viewBox="0 0 12 10"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="0.5"
          y="6"
          width="2.5"
          height="4"
          rx="0.6"
          className={filled >= 1 ? 'fill-foreground/80' : 'fill-border'}
        />
        <rect
          x="4.75"
          y="3.25"
          width="2.5"
          height="6.75"
          rx="0.6"
          className={filled >= 2 ? 'fill-foreground/80' : 'fill-border'}
        />
        <rect
          x="9"
          y="0.5"
          width="2.5"
          height="9.5"
          rx="0.6"
          className={filled >= 3 ? 'fill-foreground/85' : 'fill-border'}
        />
      </svg>
      <span>{meta.label}</span>
    </span>
  )
}
