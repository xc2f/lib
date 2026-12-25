'use client'

import { X } from 'lucide-react'
import * as React from 'react'

const SHORTCUTS: Array<{ keys: string[]; label: string }> = [
  { keys: ['⌘ / Ctrl', 'K'], label: '打开全局双语搜索' },
  { keys: ['B'], label: '切换阅读视图（中文 / 原文 / 双语）' },
  { keys: ['Alt', '←'], label: '返回刚才跳转前的位置' },
  { keys: ['['], label: '专题内跳转到上一章' },
  { keys: [']'], label: '专题内跳转到下一章' },
  { keys: ['?'], label: '打开或关闭快捷键说明' },
  { keys: ['Esc'], label: '关闭当前弹窗或浮层' },
]

export function KeyboardShortcutsModal() {
  const [open, setOpen] = React.useState(false)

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/20 p-4 backdrop-blur-[2px] dark:bg-black/50"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-border/90 bg-background p-5 shadow-xl dark:bg-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <h2 className="text-sm font-semibold text-foreground">快捷键</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="关闭快捷键说明"
            className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <ul className="mt-3 divide-y divide-border/50 text-xs">
          {SHORTCUTS.map((item) => (
            <li
              key={item.label}
              className="flex items-center justify-between gap-4 py-2.5"
            >
              <span className="text-muted-foreground">{item.label}</span>
              <span className="flex shrink-0 items-center gap-1">
                {item.keys.map((key) => (
                  <kbd
                    key={key}
                    className="rounded border border-border/80 bg-muted/50 px-1.5 py-0.5 font-mono text-[10.5px] leading-none text-foreground/85"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
