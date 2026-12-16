'use client'

import * as React from 'react'

import { BiCalloutView } from '@/components/reader/BiCalloutView'
import { BiHeadingView } from '@/components/reader/BiHeadingView'
import { BiParagraphView } from '@/components/reader/BiParagraphView'
import { CodeBlockView } from '@/components/reader/CodeBlockView'
import { BilingualFigureView, FigureBlockView } from '@/components/reader/FigureBlockView'
import { InlineMarkdown } from '@/components/reader/InlineMarkdown'
import { MathBlockView } from '@/components/reader/MathBlockView'
import type { ContentBlock } from '@/types/cms'

/**
 * Number of blocks rendered during initial SSR so Worker CPU stays O(1)
 * regardless of article length (preventing Cloudflare Workers 10ms CPU 1102).
 * Remaining blocks mount immediately on client hydration.
 */
const INITIAL_SSR_BLOCKS = 12

const STANDALONE_FIGURE_RE =
  /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)(?:\s*\n+\s*(?:\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|_([^_\n]+)_))?$/

interface ParsedStandaloneFigure {
  alt: string
  src: string
  caption?: string
}

function parseStandaloneFigureMarkdown(raw?: string | null): ParsedStandaloneFigure | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('![')) return null
  const match = trimmed.match(STANDALONE_FIGURE_RE)
  if (!match) return null
  const [, alt = '', src = '', boldStar, boldUnder, emStar, emUnder] = match
  if (!src) return null
  const caption = (boldStar ?? boldUnder ?? emStar ?? emUnder)?.trim()
  return { alt: alt.trim(), src: src.trim(), caption: caption || undefined }
}

export interface PreparedFigureMeta {
  src: string
  alt: string
  width?: number | null
  height?: number | null
}

interface BiRendererClientProps {
  blocks: ContentBlock[]
  anchors: Record<number, string>
  figures: Record<number, PreparedFigureMeta>
}

export function BiRendererClient({ blocks, anchors, figures }: BiRendererClientProps) {
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => {
    setMounted(true)
  }, [])

  // Notify TableOfContents and handle direct hash navigation once all blocks mount
  React.useEffect(() => {
    if (!mounted) return
    window.dispatchEvent(new Event('lib:content-ready'))
    if (blocks.length <= INITIAL_SSR_BLOCKS) return
    const hash = window.location.hash.slice(1)
    if (!hash) return
    const target = document.getElementById(decodeURIComponent(hash))
    if (target) {
      target.scrollIntoView()
    }
  }, [mounted, blocks.length])

  const visibleCount = mounted ? blocks.length : Math.min(blocks.length, INITIAL_SSR_BLOCKS)

  return (
    <div className="bi-article-content">
      {blocks.slice(0, visibleCount).map((block, index) => {
        const key = block.id ?? `${block.blockType}-${index}`

        switch (block.blockType) {
          case 'biParagraph': {
            const hasEn = Boolean(block.en && block.en.trim())
            const hasNote = Boolean(block.translatorNote && block.translatorNote.trim())

            if (!hasNote) {
              const zhFig = parseStandaloneFigureMarkdown(block.zh)
              const enFig = hasEn ? parseStandaloneFigureMarkdown(block.en) : null
              if (zhFig && (!hasEn || (enFig && enFig.src === zhFig.src))) {
                return (
                  <BilingualFigureView
                    key={key}
                    src={zhFig.src}
                    alt={zhFig.alt}
                    enAlt={enFig?.alt}
                    zhCaptionNode={
                      zhFig.caption ? <InlineMarkdown content={zhFig.caption} inline /> : undefined
                    }
                    enCaptionNode={
                      enFig?.caption ? <InlineMarkdown content={enFig.caption} inline /> : undefined
                    }
                  />
                )
              }
            }

            return (
              <BiParagraphView
                key={key}
                hasEn={hasEn}
                zhNode={<InlineMarkdown content={block.zh} />}
                enNode={
                  hasEn ? (
                    <InlineMarkdown
                      content={block.en!}
                      className="prose-p:my-1"
                    />
                  ) : undefined
                }
                translatorNoteNode={
                  hasNote ? (
                    <InlineMarkdown
                      content={block.translatorNote!}
                      className="prose-p:my-0 text-[13.5px] leading-relaxed"
                    />
                  ) : undefined
                }
              />
            )
          }

          case 'biHeading': {
            const anchor = anchors[index] ?? `section-${index + 1}`
            return (
              <BiHeadingView
                key={key}
                level={block.level || 'h2'}
                zh={block.zh}
                en={block.en}
                zhNode={<InlineMarkdown content={block.zh} inline />}
                enNode={block.en ? <InlineMarkdown content={block.en} inline /> : undefined}
                anchor={anchor}
              />
            )
          }

          case 'codeBlock': {
            return (
              <CodeBlockView
                key={key}
                rawCode={block.code}
                language={block.language}
                filename={block.filename}
                caption={block.caption}
              />
            )
          }

          case 'mathBlock': {
            return (
              <MathBlockView
                key={key}
                latex={block.latex}
                caption={block.caption}
              />
            )
          }

          case 'callout': {
            const hasEn = Boolean(block.en && block.en.trim())
            return (
              <BiCalloutView
                key={key}
                variant={block.variant || 'note'}
                hasEn={hasEn}
                zhNode={<InlineMarkdown content={block.zh} />}
                enNode={
                  hasEn ? (
                    <InlineMarkdown
                      content={block.en!}
                      className="prose-p:my-1"
                    />
                  ) : undefined
                }
              />
            )
          }

          case 'figureBlock': {
            const fig = figures[index]
            if (!fig) return null
            return (
              <FigureBlockView
                key={key}
                src={fig.src}
                alt={fig.alt}
                caption={block.caption}
                width={fig.width}
                height={fig.height}
              />
            )
          }

          default:
            return null
        }
      })}
    </div>
  )
}
