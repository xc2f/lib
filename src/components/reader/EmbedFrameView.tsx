'use client'

import { ArrowUpRight, Globe } from 'lucide-react'
import * as React from 'react'

interface EmbedFrameViewProps {
  blockId?: string
  src: string
  hostname?: string
  title?: string
  height?: number
  isAllowedHost: boolean
  isCorruptedSrc: boolean
}

const DEFAULT_FRAME_HEIGHT = 560
const MIN_FRAME_HEIGHT = 280
const MAX_FRAME_HEIGHT = 1800

function clampFrameHeight(height?: number): number {
  if (!height || !Number.isFinite(height)) return DEFAULT_FRAME_HEIGHT
  return Math.min(MAX_FRAME_HEIGHT, Math.max(MIN_FRAME_HEIGHT, Math.round(height)))
}

function EmbedFrameViewInner({
  blockId,
  src,
  hostname,
  title,
  height,
  isAllowedHost,
  isCorruptedSrc,
}: EmbedFrameViewProps) {
  const frameHeight = clampFrameHeight(height)
  const displayTitle = title || hostname || '交互式内容'

  return (
    <figure
      data-block-id={blockId}
      className="lib-surface not-prose my-5 scroll-mt-28 overflow-hidden rounded-xl sm:my-7"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border/80 bg-card px-3.5 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="lib-meta-tag shrink-0">Interactive</span>
          <span className="truncate text-[13px] font-medium text-foreground/90">
            {displayTitle}
          </span>
        </div>
        {src && !isCorruptedSrc && (
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="lib-print-hidden inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
          >
            <span>新窗口打开</span>
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </a>
        )}
      </div>

      {isCorruptedSrc || !src ? (
        <div className="flex flex-col items-center justify-center gap-1.5 bg-muted/25 px-4 py-8 text-center text-xs text-muted-foreground">
          <Globe className="h-5 w-5 opacity-55" strokeWidth={1.5} />
          <span>交互图表链接在导入时受损，请查看原文或重新导入该文章。</span>
        </div>
      ) : isAllowedHost ? (
        <div className="relative w-full bg-white">
          <iframe
            src={src}
            title={displayTitle}
            loading="lazy"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            allowFullScreen
            style={{ height: `${frameHeight}px` }}
            className="block w-full border-0"
          />
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2.5 bg-muted/25 px-4 py-8 text-center">
          <div className="text-xs text-muted-foreground">
            该交互内容托管于外部站点（{hostname || src}），点击下方按钮在新窗口查看。
          </div>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-card px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:border-foreground/15 hover:bg-muted/40"
          >
            <span>在新窗口打开交互内容</span>
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </a>
        </div>
      )}
    </figure>
  )
}

export const EmbedFrameView = React.memo(EmbedFrameViewInner)
