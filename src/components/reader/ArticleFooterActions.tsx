'use client'

import {
  Check,
  Download,
  Loader2,
  MessageSquareWarning,
  Printer,
  Quote,
} from 'lucide-react'
import * as React from 'react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'

interface ArticleFooterActionsProps {
  title: string
  slug: string
  seriesTitle?: string
  originalAuthor?: string | null
  originalOnly?: boolean
  allowMarkdownDownload?: boolean
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      return ok
    } catch {
      return false
    }
  }
}

export function ArticleFooterActions({
  title,
  slug,
  seriesTitle,
  originalAuthor,
  originalOnly = false,
  allowMarkdownDownload = true,
}: ArticleFooterActionsProps) {
  const { mode } = useBilingualMode()
  const [copiedCite, setCopiedCite] = React.useState(false)
  const [downloadingMd, setDownloadingMd] = React.useState(false)
  const timerRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const handleCopyMarkdownCite = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : ''
    const displayTitle = seriesTitle ? `${seriesTitle} · ${title}` : title
    const authorPart = originalAuthor ? `（${originalAuthor}）` : ''
    const cite = `[${displayTitle}${authorPart}](${url})`
    if (await copyText(cite)) {
      setCopiedCite(true)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      timerRef.current = window.setTimeout(() => {
        setCopiedCite(false)
        timerRef.current = null
      }, 1800)
    }
  }

  const handlePrint = () => {
    window.dispatchEvent(new Event('lib:prepare-print'))
    window.setTimeout(() => {
      window.print()
    }, 180)
  }

  const handleDownloadMarkdown = async () => {
    if (downloadingMd || typeof window === 'undefined') return
    setDownloadingMd(true)
    try {
      const pagePath = `${window.location.pathname}?mode=${encodeURIComponent(mode)}`
      const res = await fetch(
        `/api/markdown?page=${encodeURIComponent(pagePath)}`,
        {
          headers: { Accept: 'text/markdown' },
        },
      )
      if (!res.ok) return
      const markdown = await res.text()
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${slug || 'article'}.md`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch {
      // Ignore network/download errors
    } finally {
      setDownloadingMd(false)
    }
  }

  const feedbackHref = React.useMemo(() => {
    const fullTitle = seriesTitle ? `${seriesTitle} · ${title}` : title
    const subject = originalOnly
      ? `Lib 文库内容勘误：${fullTitle}`
      : `Lib 文库译文勘误：${fullTitle}`
    const body = [
      `文章/章节：${fullTitle}`,
      `标识：${slug}`,
      '',
      '问题位置或原文片段：',
      '',
      '建议修改：',
      '',
    ].join('\n')
    return `mailto:lib@xc2f.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }, [seriesTitle, title, slug, originalOnly])

  return (
    <div
      data-print-hidden="true"
      className="lib-print-hidden mt-8 border-t border-border/70 pt-3.5 text-xs text-muted-foreground"
    >
      <div className="-mx-2 flex flex-wrap items-center gap-x-1 gap-y-1.5">
      <button
        type="button"
        onClick={() => void handleCopyMarkdownCite()}
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-muted/65 hover:text-foreground"
      >
        {copiedCite ? (
          <Check className="h-3.5 w-3.5 text-[#4D8260] dark:text-[#78AE8B]" strokeWidth={2} />
        ) : (
          <Quote className="h-3.5 w-3.5 opacity-75" strokeWidth={1.75} />
        )}
        <span>{copiedCite ? '已复制引用' : '复制引用'}</span>
      </button>

      {allowMarkdownDownload && (
        <button
          type="button"
          disabled={downloadingMd}
          onClick={() => void handleDownloadMarkdown()}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-muted/65 hover:text-foreground disabled:opacity-50"
        >
          {downloadingMd ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin opacity-75" strokeWidth={1.75} />
          ) : (
            <Download className="h-3.5 w-3.5 opacity-75" strokeWidth={1.75} />
          )}
          <span>下载 Markdown</span>
        </button>
      )}

      <button
        type="button"
        onClick={handlePrint}
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-muted/65 hover:text-foreground"
      >
        <Printer className="h-3.5 w-3.5 opacity-75" strokeWidth={1.75} />
        <span>打印 / PDF</span>
      </button>

      <a
        href={feedbackHref}
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-muted/65 hover:text-foreground"
      >
        <MessageSquareWarning className="h-3.5 w-3.5 opacity-75" strokeWidth={1.75} />
        <span>{originalOnly ? '内容勘误' : '译文勘误'}</span>
      </a>
      </div>
    </div>
  )
}
