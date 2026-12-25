import { ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'

import { cn } from '@/lib/utils'

interface PaginationProps {
  page: number
  totalPages: number
  totalItems?: number
  itemUnit?: string
  getPageHref?: (page: number) => string
  onPageChange?: (page: number) => void
  className?: string
}

function buildPageRange(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }

  const pages: Array<number | 'ellipsis'> = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)

  if (start > 2) pages.push('ellipsis')
  for (let p = start; p <= end; p++) pages.push(p)
  if (end < total - 1) pages.push('ellipsis')

  pages.push(total)
  return pages
}

export function Pagination({
  page,
  totalPages,
  totalItems,
  itemUnit = '项',
  getPageHref,
  onPageChange,
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null

  const current = Math.min(Math.max(1, page), totalPages)
  const hasPrev = current > 1
  const hasNext = current < totalPages
  const items = buildPageRange(current, totalPages)

  const navBtnClass = (disabled: boolean) =>
    cn(
      'inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors',
      disabled
        ? 'pointer-events-none text-muted-foreground/40'
        : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
    )

  const pageBtnClass = (active: boolean) =>
    cn(
      'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-xs tabular-nums transition-colors',
      active
        ? 'bg-foreground font-medium text-background shadow-[0_1px_2px_rgba(28,24,18,0.18)]'
        : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
    )

  const renderControl = (
    targetPage: number,
    content: React.ReactNode,
    classNames: string,
    ariaLabel: string,
    disabled = false,
    isCurrent = false,
  ) => {
    if (disabled || isCurrent) {
      return (
        <span
          aria-label={ariaLabel}
          aria-current={isCurrent ? 'page' : undefined}
          aria-disabled={disabled || undefined}
          className={classNames}
        >
          {content}
        </span>
      )
    }

    if (getPageHref) {
      return (
        <Link href={getPageHref(targetPage)} aria-label={ariaLabel} className={classNames}>
          {content}
        </Link>
      )
    }

    return (
      <button
        type="button"
        onClick={() => onPageChange?.(targetPage)}
        aria-label={ariaLabel}
        className={classNames}
      >
        {content}
      </button>
    )
  }

  return (
    <nav
      aria-label="分页导航"
      className={cn(
        'mt-10 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 sm:flex-row',
        className,
      )}
    >
      <div className="text-xs tabular-nums text-muted-foreground">
        第 {current} / {totalPages} 页
        {typeof totalItems === 'number' && (
          <>
            <span className="mx-1.5 text-muted-foreground/45" aria-hidden="true">·</span>共 {totalItems} {itemUnit}
          </>
        )}
      </div>

      <div className="flex items-center gap-1">
        {renderControl(
          current - 1,
          <>
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">上一页</span>
          </>,
          navBtnClass(!hasPrev),
          '上一页',
          !hasPrev,
        )}

        <div className="flex items-center gap-1">
          {items.map((item, idx) =>
            item === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                aria-hidden="true"
                className="inline-flex h-8 w-6 items-center justify-center text-xs text-muted-foreground/60"
              >
                …
              </span>
            ) : (
              <span key={item}>
                {renderControl(
                  item,
                  item,
                  pageBtnClass(item === current),
                  `第 ${item} 页`,
                  false,
                  item === current,
                )}
              </span>
            ),
          )}
        </div>

        {renderControl(
          current + 1,
          <>
            <span className="hidden sm:inline">下一页</span>
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </>,
          navBtnClass(!hasNext),
          '下一页',
          !hasNext,
        )}
      </div>
    </nav>
  )
}
