'use client'

import { X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import * as React from 'react'

type ShortcutScope = 'global' | 'reading' | 'series-chapter'

const SHORTCUTS: Array<{
  keys: string[]
  label: string
  scope: ShortcutScope
}> = [
  { keys: ['⌘ / Ctrl', 'K'], label: '打开全局双语搜索', scope: 'global' },
  { keys: ['B'], label: '切换阅读视图（原文 / 中文 / 双语）', scope: 'reading' },
  { keys: ['F'], label: '切换专注阅读模式（隐藏侧栏）', scope: 'reading' },
  { keys: ['Alt', '←'], label: '返回刚才跳转前的位置', scope: 'reading' },
  { keys: ['['], label: '跳转到上一章', scope: 'series-chapter' },
  { keys: [']'], label: '跳转到下一章', scope: 'series-chapter' },
  { keys: ['?'], label: '打开或关闭快捷键说明', scope: 'global' },
  { keys: ['Esc'], label: '关闭当前弹窗或浮层', scope: 'global' },
]

export function KeyboardShortcutsModal() {
  const pathname = usePathname()
  const [open, setOpen] = React.useState(false)

  const isSeriesChapter = /^\/series\/[^/]+\/[^/]+/.test(pathname)
  const isReadingPage = isSeriesChapter || /^\/articles\/[^/]+/.test(pathname)

  const visibleShortcuts = React.useMemo(
    () =>
      SHORTCUTS.filter((item) => {
        if (item.scope === 'global') return true
        if (item.scope === 'reading') return isReadingPage
        return isSeriesChapter
      }),
    [isReadingPage, isSeriesChapter],
  )

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        setOpen(false)
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const isQuestionKey =
        e.key === '?' ||
        e.key === '？' ||
        (e.code === 'Slash' && e.shiftKey)
      if (!isQuestionKey) return

      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      e.preventDefault()
      setOpen((prev) => !prev)
    }

    const onOpenEvent = () => setOpen(true)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('lib:open-shortcuts', onOpenEvent)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('lib:open-shortcuts', onOpenEvent)
    }
  }, [open])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="快捷键说明"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px] animate-in fade-in-0 duration-150"
      onClick={() => setOpen(false)}
    >
      <div
        className="lib-surface-popover w-full max-w-[400px] overflow-hidden rounded-xl bg-card animate-in fade-in-0 zoom-in-[0.98] duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border/80 px-5 py-3.5">
          <h2 className="text-[14.5px] font-semibold tracking-[-0.015em] text-foreground">
            快捷键
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="关闭快捷键说明"
            className="-mr-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <ul className="divide-y divide-border/65 px-5 py-1.5 text-xs">
          {visibleShortcuts.map((item) => (
            <li
              key={item.label}
              className="flex items-center justify-between gap-4 py-2.5"
            >
              <span className="text-foreground/85">{item.label}</span>
              <span className="flex shrink-0 items-center gap-1">
                {item.keys.map((key) => (
                  <kbd
                    key={key}
                    className="rounded border border-border bg-muted/65 px-1.5 py-0.5 font-mono text-[10.5px] leading-none text-foreground/85 shadow-[0_1px_0_hsl(var(--border))]"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>

        <div className="border-t border-border/75 bg-muted/35 px-5 py-2 text-[11px] text-muted-foreground">
          按 <kbd className="mx-0.5 rounded border border-border bg-card px-1 py-[1px] font-mono text-[10px] leading-none shadow-[0_1px_0_hsl(var(--border))]">?</kbd> 可随时打开或关闭此面板
        </div>
      </div>
    </div>
  )
}
