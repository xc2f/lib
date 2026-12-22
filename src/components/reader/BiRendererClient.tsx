'use client'

import * as React from 'react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { BiCalloutView } from '@/components/reader/BiCalloutView'
import { BiHeadingView } from '@/components/reader/BiHeadingView'
import { BiParagraphView } from '@/components/reader/BiParagraphView'
import { CodeBlockView } from '@/components/reader/CodeBlockView'
import { BilingualFigureView, FigureBlockView } from '@/components/reader/FigureBlockView'
import { FootnoteBackLink } from '@/components/reader/FootnoteAnchor'
import { GlossaryHighlightProvider } from '@/components/reader/GlossaryHighlightLayer'
import { InlineMarkdown } from '@/components/reader/InlineMarkdown'
import { MathBlockView } from '@/components/reader/MathBlockView'
import {
  type PinnedBlockItem,
  useOptionalPinnedBlocks,
} from '@/components/reader/PinnedBlocksProvider'
import { parseFootnoteDefinition } from '@/lib/footnotes'
import type { ReaderGlossaryTerm } from '@/lib/glossaryHighlight'
import {
  parseStandaloneFigureMarkdown,
  stripDuplicateImagesFromMarkdown,
} from '@/lib/markdown'
import type { ContentBlock } from '@/types/cms'

/**
 * Number of blocks rendered during initial SSR so Worker CPU stays O(1)
 * regardless of article length (preventing Cloudflare Workers 10ms CPU 1102).
 * Remaining blocks mount immediately on client hydration.
 */
const INITIAL_SSR_BLOCKS = 12

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildEnglishTermRegex(term: string): RegExp | null {
  const trimmed = term.trim()
  if (!trimmed) return null
  const escaped = escapeRegExp(trimmed)
  const startsWithWord = /^[a-z0-9]/i.test(trimmed)
  const endsWithWord = /[a-z0-9]$/i.test(trimmed)
  const prefix = startsWithWord ? '(?<![a-z0-9])' : ''
  const suffix = endsWithWord ? '(?![a-z0-9])' : ''
  return new RegExp(`${prefix}${escaped}${suffix}`, 'i')
}

function stripInlineMarkdown(value: string): string {
  return value
    .replace(/`([^`]+)`/g, '$1')
    .replace(/`/g, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function matchBlockLangs(
  block: ContentBlock,
  enRegex: RegExp | null,
  zhNormalized: string,
): { matched: boolean; zhMatched: boolean; enMatched: boolean } {
  const check = (text?: string | null): boolean => {
    if (!text) return false
    const plainText = stripInlineMarkdown(text)
    if (enRegex && (enRegex.test(text) || enRegex.test(plainText))) return true
    if (
      zhNormalized.length >= 2 &&
      (text.toLowerCase().includes(zhNormalized) ||
        plainText.toLowerCase().includes(zhNormalized))
    ) {
      return true
    }
    return false
  }

  if (
    block.blockType === 'biParagraph' ||
    block.blockType === 'callout' ||
    block.blockType === 'biHeading'
  ) {
    const zhMatched = check(block.zh)
    const enMatched = check(block.en)
    return { matched: zhMatched || enMatched, zhMatched, enMatched }
  }
  return { matched: false, zhMatched: false, enMatched: false }
}

interface LocatedTermTarget {
  blockId?: string
  anchor?: string
  zhMatched: boolean
  enMatched: boolean
}

function findTermTarget(
  blocks: ContentBlock[],
  anchors: Record<number, string>,
  term: string,
  termZh: string,
  hash: string,
): LocatedTermTarget | null {
  const enRegex = buildEnglishTermRegex(term)
  const zhNormalized = termZh.trim().toLowerCase()
  if (!enRegex && zhNormalized.length < 2) return null

  const getKey = (block: ContentBlock, idx: number) =>
    block.id ?? `${block.blockType}-${idx}`

  // 1. If a section hash is present, search inside that section first
  if (hash) {
    const sectionIndex = blocks.findIndex(
      (b, idx) => b.blockType === 'biHeading' && anchors[idx] === hash,
    )
    if (sectionIndex >= 0) {
      for (let i = sectionIndex + 1; i < blocks.length; i += 1) {
        const block = blocks[i]!
        if (block.blockType === 'biHeading') break
        if (block.blockType === 'biParagraph' || block.blockType === 'callout') {
          const hit = matchBlockLangs(block, enRegex, zhNormalized)
          if (hit.matched) {
            return {
              blockId: getKey(block, i),
              zhMatched: hit.zhMatched,
              enMatched: hit.enMatched,
            }
          }
        }
      }
      const headingHit = matchBlockLangs(blocks[sectionIndex]!, enRegex, zhNormalized)
      if (headingHit.matched) {
        return {
          anchor: hash,
          zhMatched: headingHit.zhMatched,
          enMatched: headingHit.enMatched,
        }
      }
    }
  }

  // 2. Fallback: first matching paragraph/callout in the whole article
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]!
    if (block.blockType === 'biParagraph' || block.blockType === 'callout') {
      const hit = matchBlockLangs(block, enRegex, zhNormalized)
      if (hit.matched) {
        return {
          blockId: getKey(block, i),
          zhMatched: hit.zhMatched,
          enMatched: hit.enMatched,
        }
      }
    }
  }

  // 3. Fallback: first matching heading
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]!
    if (block.blockType === 'biHeading') {
      const hit = matchBlockLangs(block, enRegex, zhNormalized)
      if (hit.matched) {
        return {
          anchor: anchors[i] ?? `section-${i + 1}`,
          zhMatched: hit.zhMatched,
          enMatched: hit.enMatched,
        }
      }
    }
  }

  return null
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
  footnoteNumbers?: Record<string, number>
  glossaryTerms?: ReaderGlossaryTerm[]
}

interface FootnoteBlockViewProps {
  id: string
  number: number
  isFirstInGroup: boolean
  zhNode?: React.ReactNode
  enNode?: React.ReactNode
}

function FootnoteBlockView({
  id,
  number,
  isFirstInGroup,
  zhNode,
  enNode,
}: FootnoteBlockViewProps) {
  const { mode } = useBilingualMode()
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showBoth = mode === 'zh-en' || mode === 'en-zh'

  const primary = englishFirst ? (enNode ?? zhNode) : (zhNode ?? enNode)
  const secondary = showBoth ? (englishFirst ? zhNode : enNode) : undefined

  return (
    <aside
      id={`fn-${id}`}
      className={
        isFirstInGroup
          ? 'mt-12 scroll-mt-24 border-t border-border/70 pt-5'
          : 'mt-2.5 scroll-mt-24'
      }
    >
      {isFirstInGroup && (
        <div className="mb-3 text-xs font-medium text-muted-foreground/80">
          {englishFirst ? 'Notes' : '注释'}
        </div>
      )}
      <div className="flex items-baseline gap-2.5 text-[13.5px] leading-relaxed text-muted-foreground">
        <FootnoteBackLink id={id} number={number} />
        <div className="min-w-0 flex-1 space-y-1 [&_a]:text-primary [&_a]:underline [&_a]:decoration-primary/35 [&_a]:underline-offset-4 hover:[&_a]:decoration-primary">
          {primary && <div>{primary}</div>}
          {secondary && (
            <div className="text-xs leading-relaxed text-muted-foreground/75">
              {secondary}
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}

export function BiRendererClient({
  blocks,
  anchors,
  figures,
  footnoteNumbers,
  glossaryTerms,
}: BiRendererClientProps) {
  const { mode } = useBilingualMode()
  const pinnedCtx = useOptionalPinnedBlocks()
  const modeRef = React.useRef(mode)
  modeRef.current = mode

  const [mounted, setMounted] = React.useState(false)
  const containerRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    setMounted(true)
  }, [])

  // Register structured block metadata so marquee box-selection can package any combination of blocks
  React.useEffect(() => {
    if (!pinnedCtx) return
    const catalog = new Map<string, PinnedBlockItem>()
    const calloutLabels: Record<string, string> = {
      note: '提示',
      warning: '注意',
      translator: '译者按',
    }

    blocks.forEach((block, index) => {
      const key = block.id ?? `${block.blockType}-${index}`
      switch (block.blockType) {
        case 'biParagraph': {
          const hasEn = Boolean(block.en && block.en.trim())
          const hasNote = Boolean(block.translatorNote && block.translatorNote.trim())
          const zhFnDef = parseFootnoteDefinition(block.zh)
          const enFnDef = hasEn ? parseFootnoteDefinition(block.en) : null
          if ((zhFnDef || enFnDef) && !hasNote) return

          if (!hasNote) {
            const zhFig = parseStandaloneFigureMarkdown(block.zh)
            const enFig = hasEn ? parseStandaloneFigureMarkdown(block.en) : null
            if (zhFig && (!hasEn || (enFig && enFig.src === zhFig.src))) {
              catalog.set(key, {
                blockId: key,
                kind: 'figure',
                label: '插图',
                payload: {
                  kind: 'figure',
                  src: zhFig.src,
                  alt: zhFig.alt,
                  captionText: zhFig.caption ? stripInlineMarkdown(zhFig.caption) : null,
                  secondaryCaptionText: enFig?.caption
                    ? stripInlineMarkdown(enFig.caption)
                    : null,
                },
              })
              return
            }
          }

          catalog.set(key, {
            blockId: key,
            kind: 'paragraph',
            label: '段落',
            payload: {
              kind: 'paragraph',
              zh: block.zh,
              en: hasEn ? block.en : null,
              translatorNote: hasNote ? block.translatorNote : null,
            },
          })
          break
        }
        case 'biHeading': {
          catalog.set(key, {
            blockId: key,
            kind: 'heading',
            label: '小节',
            payload: {
              kind: 'heading',
              level: block.level || 'h2',
              zh: block.zh,
              en: block.en,
            },
          })
          break
        }
        case 'codeBlock': {
          catalog.set(key, {
            blockId: key,
            kind: 'code',
            label: '代码',
            payload: {
              kind: 'code',
              rawCode: block.code,
              language: block.language,
              filename: block.filename,
              caption: block.caption,
            },
          })
          break
        }
        case 'mathBlock': {
          catalog.set(key, {
            blockId: key,
            kind: 'math',
            label: '公式',
            payload: {
              kind: 'math',
              latex: block.latex,
              caption: block.caption,
            },
          })
          break
        }
        case 'callout': {
          const variant = block.variant || 'note'
          catalog.set(key, {
            blockId: key,
            kind: 'callout',
            label: calloutLabels[variant] ?? '提示',
            payload: {
              kind: 'callout',
              variant,
              zh: block.zh,
              en: block.en,
            },
          })
          break
        }
        case 'figureBlock': {
          const fig = figures[index]
          if (!fig) return
          catalog.set(key, {
            blockId: key,
            kind: 'figure',
            label: '插图',
            payload: {
              kind: 'figure',
              src: fig.src,
              alt: fig.alt,
              captionText: block.caption,
            },
          })
          break
        }
        default:
          break
      }
    })

    pinnedCtx.registerBlockCatalog(catalog)
  }, [pinnedCtx, blocks, figures])

  // Notify TableOfContents and handle direct hash / glossary term navigation once all blocks mount
  React.useEffect(() => {
    if (!mounted) return
    window.dispatchEvent(new Event('lib:content-ready'))

    const rawHash = window.location.hash.slice(1)
    let decodedHash = ''
    if (rawHash) {
      try {
        decodedHash = decodeURIComponent(rawHash)
      } catch {
        decodedHash = rawHash
      }
    }

    const searchParams = new URLSearchParams(window.location.search)
    const term = searchParams.get('term')?.trim() ?? ''
    const termZh = searchParams.get('termZh')?.trim() ?? ''

    if (term || termZh) {
      const located = findTermTarget(blocks, anchors, term, termZh, decodedHash)
      const targetEl = located?.blockId
        ? document.querySelector<HTMLElement>(
            `[data-block-id="${CSS.escape(located.blockId)}"]`,
          )
        : located?.anchor
          ? document.getElementById(located.anchor)
          : decodedHash
            ? document.getElementById(decodedHash)
            : null

      if (targetEl) {
        const HEADER_SAFE_TOP = 104
        let userInteracted = false
        let flashTimerId: number | undefined
        let stopObserveTimerId: number | undefined
        let rafId: number | undefined

        const scrollTargetIntoSafeView = (behavior: ScrollBehavior) => {
          const rect = targetEl.getBoundingClientRect()
          const desiredTop = Math.max(
            HEADER_SAFE_TOP,
            Math.min(Math.round(window.innerHeight * 0.24), 220),
          )
          const nextY = Math.max(0, Math.round(rect.top + window.scrollY - desiredTop))
          window.scrollTo({ top: nextY, behavior })
        }

        const markUserInteracted = () => {
          userInteracted = true
          observer?.disconnect()
        }

        const observer =
          typeof ResizeObserver !== 'undefined' && containerRef.current
            ? new ResizeObserver(() => {
                if (userInteracted) return
                const rect = targetEl.getBoundingClientRect()
                // Re-align silently if async layout shifts (bilingual expand, Shiki, images) pushed it under the sticky header or out of view
                if (rect.top < HEADER_SAFE_TOP || rect.top > window.innerHeight * 0.72) {
                  scrollTargetIntoSafeView('auto')
                }
              })
            : null

        window.addEventListener('wheel', markUserInteracted, { passive: true, once: true })
        window.addEventListener('touchstart', markUserInteracted, { passive: true, once: true })
        window.addEventListener('keydown', markUserInteracted, { once: true })

        rafId = window.requestAnimationFrame(() => {
          // Wait one more frame so BilingualProvider / initial hydration layout settles first
          rafId = window.requestAnimationFrame(() => {
            // Auto-expand the secondary language only when the currently visible language didn't match
            if (located?.blockId) {
              const currentMode = modeRef.current
              const needsExpand =
                (currentMode === 'zh' && !located.zhMatched && located.enMatched) ||
                (currentMode === 'en' && !located.enMatched && located.zhMatched)
              if (needsExpand) {
                window.dispatchEvent(
                  new CustomEvent('lib:expand-block', {
                    detail: { blockId: located.blockId },
                  }),
                )
              }
            }

            if (!userInteracted) {
              scrollTargetIntoSafeView('smooth')
            }
            if (observer && containerRef.current) {
              observer.observe(containerRef.current)
              stopObserveTimerId = window.setTimeout(() => {
                observer.disconnect()
              }, 1200)
            }
            targetEl.classList.remove('lib-term-locate-flash')
            void targetEl.offsetWidth
            targetEl.classList.add('lib-term-locate-flash')
            flashTimerId = window.setTimeout(() => {
              targetEl.classList.remove('lib-term-locate-flash')
            }, 3000)
          })
        })

        return () => {
          if (rafId !== undefined) window.cancelAnimationFrame(rafId)
          if (flashTimerId !== undefined) window.clearTimeout(flashTimerId)
          if (stopObserveTimerId !== undefined) window.clearTimeout(stopObserveTimerId)
          observer?.disconnect()
          window.removeEventListener('wheel', markUserInteracted)
          window.removeEventListener('touchstart', markUserInteracted)
          window.removeEventListener('keydown', markUserInteracted)
        }
      }
    }

    if (blocks.length <= INITIAL_SSR_BLOCKS) return
    if (!decodedHash) return
    const target = document.getElementById(decodedHash)
    if (target) {
      target.scrollIntoView()
    }
  }, [mounted, blocks, anchors])

  const visibleCount = mounted ? blocks.length : Math.min(blocks.length, INITIAL_SSR_BLOCKS)

  return (
    <div ref={containerRef} className="bi-article-content relative">
      <GlossaryHighlightProvider
        terms={glossaryTerms}
        containerRef={containerRef}
        mounted={mounted}
      >
      {blocks.slice(0, visibleCount).map((block, index) => {
        const key = block.id ?? `${block.blockType}-${index}`

        switch (block.blockType) {
          case 'biParagraph': {
            const hasEn = Boolean(block.en && block.en.trim())
            const hasNote = Boolean(block.translatorNote && block.translatorNote.trim())

            const zhFnDef = parseFootnoteDefinition(block.zh)
            const enFnDef = hasEn ? parseFootnoteDefinition(block.en) : null
            const fnId = zhFnDef?.id ?? enFnDef?.id
            if (fnId && !hasNote) {
              const prevBlock = index > 0 ? blocks[index - 1] : undefined
              const prevIsFootnote =
                prevBlock?.blockType === 'biParagraph' &&
                Boolean(
                  parseFootnoteDefinition(prevBlock.zh) || parseFootnoteDefinition(prevBlock.en),
                )
              const fnNum = footnoteNumbers?.[fnId] ?? 1
              return (
                <FootnoteBlockView
                  key={key}
                  id={fnId}
                  number={fnNum}
                  isFirstInGroup={!prevIsFootnote}
                  zhNode={
                    zhFnDef ? (
                      <InlineMarkdown content={zhFnDef.body} inline />
                    ) : undefined
                  }
                  enNode={
                    enFnDef ? (
                      <InlineMarkdown content={enFnDef.body} inline />
                    ) : undefined
                  }
                />
              )
            }

            if (!hasNote) {
              const zhFig = parseStandaloneFigureMarkdown(block.zh)
              const enFig = hasEn ? parseStandaloneFigureMarkdown(block.en) : null
              if (zhFig && (!hasEn || (enFig && enFig.src === zhFig.src))) {
                return (
                  <BilingualFigureView
                    key={key}
                    blockId={key}
                    src={zhFig.src}
                    alt={zhFig.alt}
                    enAlt={enFig?.alt}
                    zhCaptionText={zhFig.caption ? stripInlineMarkdown(zhFig.caption) : null}
                    enCaptionText={enFig?.caption ? stripInlineMarkdown(enFig.caption) : null}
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

            const englishFirst = mode === 'en' || mode === 'en-zh'
            const effectiveZh =
              hasEn && englishFirst
                ? stripDuplicateImagesFromMarkdown(block.zh, block.en!)
                : block.zh
            const effectiveEn =
              hasEn && !englishFirst
                ? stripDuplicateImagesFromMarkdown(block.en!, block.zh)
                : (block.en ?? '')

            const zhHasContent = Boolean(effectiveZh.trim())
            const enHasContent = Boolean(effectiveEn.trim())

            if (englishFirst && !zhHasContent && enHasContent) {
              return (
                <BiParagraphView
                  key={key}
                  blockId={key}
                  hasEn={false}
                  pinContent={{
                    zh: effectiveEn,
                    translatorNote: hasNote ? block.translatorNote : null,
                  }}
                  zhNode={<InlineMarkdown content={effectiveEn} footnoteNumbers={footnoteNumbers} />}
                  translatorNoteNode={
                    hasNote ? (
                      <InlineMarkdown
                        content={block.translatorNote!}
                        className="prose-p:my-0 text-[13.5px] leading-relaxed"
                        footnoteNumbers={footnoteNumbers}
                      />
                    ) : undefined
                  }
                />
              )
            }

            return (
              <BiParagraphView
                key={key}
                blockId={key}
                hasEn={enHasContent}
                pinContent={{
                  zh: effectiveZh,
                  en: enHasContent ? effectiveEn : null,
                  translatorNote: hasNote ? block.translatorNote : null,
                }}
                zhNode={<InlineMarkdown content={effectiveZh} footnoteNumbers={footnoteNumbers} />}
                enNode={
                  enHasContent ? (
                    <InlineMarkdown
                      content={effectiveEn}
                      className="prose-p:my-1"
                      footnoteNumbers={footnoteNumbers}
                    />
                  ) : undefined
                }
                translatorNoteNode={
                  hasNote ? (
                    <InlineMarkdown
                      content={block.translatorNote!}
                      className="prose-p:my-0 text-[13.5px] leading-relaxed"
                      footnoteNumbers={footnoteNumbers}
                    />
                  ) : undefined
                }
              />
            )
          }

          case 'biHeading': {
            const anchor = anchors[index] ?? `section-${index + 1}`
            const followsHeading = index > 0 && blocks[index - 1]?.blockType === 'biHeading'
            return (
              <BiHeadingView
                key={key}
                blockId={key}
                level={block.level || 'h2'}
                zh={block.zh}
                en={block.en}
                zhNode={<InlineMarkdown content={block.zh} inline />}
                enNode={block.en ? <InlineMarkdown content={block.en} inline /> : undefined}
                anchor={anchor}
                followsHeading={followsHeading}
              />
            )
          }

          case 'codeBlock': {
            return (
              <CodeBlockView
                key={key}
                blockId={key}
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
                blockId={key}
                latex={block.latex}
                caption={block.caption}
              />
            )
          }

          case 'callout': {
            const hasEn = Boolean(block.en && block.en.trim())
            const englishFirst = mode === 'en' || mode === 'en-zh'
            const effectiveZh =
              hasEn && englishFirst
                ? stripDuplicateImagesFromMarkdown(block.zh, block.en!)
                : block.zh
            const effectiveEn =
              hasEn && !englishFirst
                ? stripDuplicateImagesFromMarkdown(block.en!, block.zh)
                : (block.en ?? '')
            const enHasContent = Boolean(effectiveEn.trim())
            return (
              <BiCalloutView
                key={key}
                blockId={key}
                variant={block.variant || 'note'}
                hasEn={enHasContent}
                pinContent={{
                  zh: effectiveZh,
                  en: enHasContent ? effectiveEn : null,
                }}
                zhNode={<InlineMarkdown content={effectiveZh} footnoteNumbers={footnoteNumbers} />}
                enNode={
                  enHasContent ? (
                    <InlineMarkdown
                      content={effectiveEn}
                      className="prose-p:my-1"
                      footnoteNumbers={footnoteNumbers}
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
                blockId={key}
                src={fig.src}
                alt={fig.alt}
                caption={block.caption}
                captionText={block.caption}
                width={fig.width}
                height={fig.height}
              />
            )
          }

          default:
            return null
        }
      })}
      </GlossaryHighlightProvider>
    </div>
  )
}
