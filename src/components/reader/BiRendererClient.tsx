'use client'

import * as React from 'react'

import {
  BEFORE_BILINGUAL_MODE_CHANGE_EVENT,
  SCROLL_ANCHOR_ADJUSTED_EVENT,
  useBilingualMode,
} from '@/components/bilingual/BilingualProvider'
import { BiCalloutView } from '@/components/reader/BiCalloutView'
import { BiHeadingView, splitHeadingNumber } from '@/components/reader/BiHeadingView'
import { BiParagraphView } from '@/components/reader/BiParagraphView'
import { CodeBlockView } from '@/components/reader/CodeBlockView'
import { EmbedFrameView } from '@/components/reader/EmbedFrameView'
import { BilingualFigureView, FigureBlockView } from '@/components/reader/FigureBlockView'
import {
  FootnoteBackLink,
  type FootnotePreviewEntry,
  FootnotePreviewProvider,
} from '@/components/reader/FootnoteAnchor'
import { GlossaryHighlightProvider } from '@/components/reader/GlossaryHighlightLayer'
import { InlineMarkdown } from '@/components/reader/InlineMarkdown'
import { MathBlockView } from '@/components/reader/MathBlockView'
import { VideoBlockView } from '@/components/reader/VideoBlockView'
import {
  type PinnedBlockDraft,
  useOptionalPinnedBlocks,
} from '@/components/reader/PinnedBlocksProvider'
import { useReaderPreferences } from '@/components/reader/ReaderPreferencesProvider'
import { parseFootnoteDefinition } from '@/lib/footnotes'
import type { ReaderGlossaryTerm } from '@/lib/glossaryHighlight'
import {
  extractCollapsibleCalloutParts,
  extractStandaloneCodeFromCallout,
  getIframePairingKey,
  isCollapsibleCalloutBlock,
  resolveDistinctSecondaryMarkdown,
  resolveStandaloneFigureBlock,
  parseStandaloneIframeMarkdown,
  parseStandaloneVideosMarkdown,
  stripInlineMarkdown,
} from '@/lib/markdown'
import { escapeRegExp } from '@/lib/utils'
import type { BiParagraphBlock, ContentBlock } from '@/types/cms'

interface ResolvedStandaloneIframe {
  src: string
  darkSrc?: string
  hostname?: string
  zhTitle?: string
  enTitle?: string
  height?: number
  themeHint?: 'light' | 'dark'
  isAllowedHost: boolean
  isCorruptedSrc: boolean
}

function resolveStandaloneIframe(
  block: BiParagraphBlock,
): ResolvedStandaloneIframe | null {
  const hasZh = Boolean(block.zh && block.zh.trim())
  const hasEn = Boolean(block.en && block.en.trim())
  const zhIframe = hasZh ? parseStandaloneIframeMarkdown(block.zh) : null
  const enIframe = hasEn ? parseStandaloneIframeMarkdown(block.en) : null
  if (!zhIframe && !enIframe) return null
  if (hasZh && !zhIframe) return null
  if (hasEn && !enIframe) return null
  const resolved =
    zhIframe && !zhIframe.isCorruptedSrc
      ? zhIframe
      : enIframe && !enIframe.isCorruptedSrc
        ? enIframe
        : (zhIframe ?? enIframe)!
  return {
    src: resolved.src,
    hostname: resolved.hostname,
    zhTitle: zhIframe?.title,
    enTitle: enIframe?.title,
    height: resolved.height ?? enIframe?.height ?? zhIframe?.height,
    themeHint: resolved.themeHint ?? enIframe?.themeHint ?? zhIframe?.themeHint,
    isAllowedHost: resolved.isAllowedHost,
    isCorruptedSrc: resolved.isCorruptedSrc,
  }
}

interface ResolvedStandaloneVideo {
  src: string
  darkSrc?: string
  poster?: string
  darkPoster?: string
  width?: number
  height?: number
  zhAriaLabel?: string
  enAriaLabel?: string
  zhCaption?: string
  enCaption?: string
  autoPlay: boolean
  loop: boolean
  muted: boolean
  playsInline: boolean
  controls: boolean
  isCorruptedSrc: boolean
}

function resolveStandaloneVideos(
  block: BiParagraphBlock,
): ResolvedStandaloneVideo[] | null {
  const hasZh = Boolean(block.zh && block.zh.trim())
  const hasEn = Boolean(block.en && block.en.trim())
  const zhVideos = hasZh ? parseStandaloneVideosMarkdown(block.zh) : null
  const enVideos = hasEn ? parseStandaloneVideosMarkdown(block.en) : null
  if (!zhVideos && !enVideos) return null
  // Only treat as standalone video(s) if every non-empty language field consists solely of videos
  if (hasZh && !zhVideos) return null
  if (hasEn && !enVideos) return null

  const count = Math.max(zhVideos?.length ?? 0, enVideos?.length ?? 0)
  if (count === 0) return null

  const resolved: ResolvedStandaloneVideo[] = []
  for (let i = 0; i < count; i += 1) {
    const zhVideo = zhVideos?.[i]
    const enVideo = enVideos?.[i]
    const primary =
      zhVideo && !zhVideo.isCorruptedSrc
        ? zhVideo
        : enVideo && !enVideo.isCorruptedSrc
          ? enVideo
          : (zhVideo ?? enVideo)
    if (!primary) continue
    resolved.push({
      src: primary.src,
      darkSrc: primary.darkSrc ?? enVideo?.darkSrc ?? zhVideo?.darkSrc,
      poster: primary.poster ?? enVideo?.poster ?? zhVideo?.poster,
      darkPoster: primary.darkPoster ?? enVideo?.darkPoster ?? zhVideo?.darkPoster,
      width: primary.width ?? enVideo?.width ?? zhVideo?.width,
      height: primary.height ?? enVideo?.height ?? zhVideo?.height,
      zhAriaLabel: zhVideo?.ariaLabel,
      enAriaLabel: enVideo?.ariaLabel,
      zhCaption: hasZh ? zhVideo?.caption : enVideo?.caption,
      enCaption: hasZh ? enVideo?.caption : undefined,
      autoPlay: primary.autoPlay,
      loop: primary.loop,
      muted: primary.muted,
      playsInline: primary.playsInline,
      controls: primary.controls,
      isCorruptedSrc: primary.isCorruptedSrc,
    })
  }
  return resolved.length > 0 ? resolved : null
}

function computeThemePairedIframes(blocks: ContentBlock[]): {
  mergedByIndex: Map<number, ResolvedStandaloneIframe>
  skippedIndices: Set<number>
} {
  const mergedByIndex = new Map<number, ResolvedStandaloneIframe>()
  const skippedIndices = new Set<number>()

  for (let i = 0; i < blocks.length - 1; i += 1) {
    if (skippedIndices.has(i)) continue
    const first = blocks[i]
    const second = blocks[i + 1]
    if (
      !first ||
      !second ||
      first.blockType !== 'biParagraph' ||
      second.blockType !== 'biParagraph'
    ) {
      continue
    }
    if (first.translatorNote?.trim() || second.translatorNote?.trim()) continue

    const iframeA = resolveStandaloneIframe(first)
    const iframeB = resolveStandaloneIframe(second)
    if (
      !iframeA ||
      !iframeB ||
      iframeA.isCorruptedSrc ||
      iframeB.isCorruptedSrc ||
      !iframeA.themeHint ||
      !iframeB.themeHint ||
      iframeA.themeHint === iframeB.themeHint
    ) {
      continue
    }

    const keyA = getIframePairingKey(iframeA.src)
    const keyB = getIframePairingKey(iframeB.src)
    if (!keyA || keyA !== keyB) continue

    const light = iframeA.themeHint === 'light' ? iframeA : iframeB
    const dark = iframeA.themeHint === 'dark' ? iframeA : iframeB
    mergedByIndex.set(i, {
      ...light,
      darkSrc: dark.src,
      zhTitle: light.zhTitle ?? dark.zhTitle,
      enTitle: light.enTitle ?? dark.enTitle,
      height: light.height ?? dark.height,
    })
    skippedIndices.add(i + 1)
  }

  return { mergedByIndex, skippedIndices }
}

/**
 * Number of blocks rendered during initial SSR so Worker CPU stays O(1)
 * regardless of article length (preventing Cloudflare Workers 10ms CPU 1102).
 * Remaining blocks mount immediately on client hydration.
 */
const INITIAL_SSR_BLOCKS = 12

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

type ReadingScrollAnchor =
  | {
      kind: 'block'
      blockId: string
      top: number
      height: number
      safeTop: number
      readingLineY: number
    }
  | {
      kind: 'container-bottom'
      bottom: number
    }

const SCROLL_CANCEL_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
])

function getHeaderBottom(): number {
  const header = document.querySelector<HTMLElement>('header')
  if (!header) return 0
  const rect = header.getBoundingClientRect()
  return rect.bottom > 0 && rect.height > 0 ? rect.bottom : 0
}

function captureReadingAnchor(container: HTMLElement): ReadingScrollAnchor | null {
  if (window.scrollY <= 16) return null

  const headerBottom = getHeaderBottom()
  const safeTop = headerBottom + 20
  const readingLineY = Math.min(window.innerHeight * 0.4, safeTop + 16)

  const candidates = container.querySelectorAll<HTMLElement>('[data-block-id]')
  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i]!
    const blockId = el.dataset.blockId
    if (!blockId) continue
    const rect = el.getBoundingClientRect()
    if (rect.height <= 0 || rect.width <= 0) continue
    if (rect.bottom <= readingLineY) continue
    if (rect.top >= window.innerHeight) break
    return {
      kind: 'block',
      blockId,
      top: rect.top,
      height: rect.height,
      safeTop,
      readingLineY,
    }
  }

  const containerRect = container.getBoundingClientRect()
  if (containerRect.bottom <= readingLineY) {
    return {
      kind: 'container-bottom',
      bottom: containerRect.bottom,
    }
  }

  return null
}

function scrollInstantlyTo(top: number) {
  const html = document.documentElement
  const prevScrollBehavior = html.style.scrollBehavior
  html.style.scrollBehavior = 'auto'
  try {
    window.scrollTo({ top, behavior: 'instant' as ScrollBehavior })
  } catch {
    window.scrollTo(0, top)
  }
  html.style.scrollBehavior = prevScrollBehavior
}

function alignToReadingAnchor(
  container: HTMLElement,
  anchor: ReadingScrollAnchor,
  thresholdPx = 0.5,
): boolean {
  let delta = 0
  if (anchor.kind === 'container-bottom') {
    const rect = container.getBoundingClientRect()
    delta = rect.bottom - anchor.bottom
  } else {
    const targetEl = container.querySelector<HTMLElement>(
      `[data-block-id="${CSS.escape(anchor.blockId)}"]`,
    )
    if (!targetEl) return false
    const rect = targetEl.getBoundingClientRect()
    if (rect.height <= 0 && rect.width <= 0) return false

    let desiredTop = anchor.top
    if (anchor.top < anchor.safeTop && anchor.top + rect.height < anchor.readingLineY) {
      const ratio =
        anchor.height > 0
          ? Math.min(1, Math.max(0, (anchor.readingLineY - anchor.top) / anchor.height))
          : 0
      desiredTop = Math.min(anchor.safeTop, anchor.readingLineY - ratio * rect.height)
    }
    delta = rect.top - desiredTop
  }

  if (Math.abs(delta) < thresholdPx) return false
  const maxScrollY = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  )
  const nextY = Math.min(maxScrollY, Math.max(0, window.scrollY + delta))
  if (Math.abs(nextY - window.scrollY) < thresholdPx) return false

  scrollInstantlyTo(nextY)
  window.dispatchEvent(new Event(SCROLL_ANCHOR_ADJUSTED_EVENT))
  return true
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
  blockId?: string
  id: string
  number: number
  labelWidthClass?: string
  isFirstInGroup: boolean
  showGroupHeading?: boolean
  zhNode?: React.ReactNode
  enNode?: React.ReactNode
}

function FootnoteBlockView({
  blockId,
  id,
  number,
  labelWidthClass,
  isFirstInGroup,
  showGroupHeading = true,
  zhNode,
  enNode,
}: FootnoteBlockViewProps) {
  const { mode } = useBilingualMode()
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showBoth = mode === 'zh-en' || mode === 'en-zh'

  const primary = englishFirst ? (enNode ?? zhNode) : (zhNode ?? enNode)
  const secondary =
    showBoth && zhNode && enNode ? (englishFirst ? zhNode : enNode) : undefined

  return (
    <>
      {isFirstInGroup && showGroupHeading && (
        <div
          data-footnote-heading="true"
          className="mt-12 border-t border-border/70 pt-5 text-xs font-medium text-muted-foreground/80"
        >
          注释
        </div>
      )}
      <aside
        id={`fn-${id}`}
        data-block-id={blockId}
        className={isFirstInGroup ? 'mt-3 scroll-mt-24' : 'mt-2.5 scroll-mt-24'}
      >
        <div className="flex items-baseline gap-2 text-[13.5px] leading-relaxed text-muted-foreground">
          <FootnoteBackLink id={id} number={number} className={labelWidthClass} />
          <div className="lib-rich-links min-w-0 flex-1 space-y-1 [&_a]:text-primary [&_a]:underline [&_a]:decoration-primary/35 [&_a]:decoration-[1px] [&_a]:underline-offset-[3px] [&_a]:transition-colors hover:[&_a]:decoration-primary [&_a_code]:text-primary">
            {primary && <div>{primary}</div>}
            {secondary && (
              <div className="text-xs leading-relaxed text-muted-foreground/75">
                {secondary}
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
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
  const { fontSize, bilingualLayout, focusMode } = useReaderPreferences()
  const pinnedCtx = useOptionalPinnedBlocks()
  const modeRef = React.useRef(mode)
  modeRef.current = mode

  const footnoteEntries = React.useMemo(() => {
    const map: Record<string, FootnotePreviewEntry> = {}
    for (const block of blocks) {
      if (block.blockType !== 'biParagraph') continue
      if (block.translatorNote && block.translatorNote.trim()) continue
      const zhFnDef = parseFootnoteDefinition(block.zh)
      const enFnDef =
        block.en && block.en.trim() ? parseFootnoteDefinition(block.en) : null
      const fnId = zhFnDef?.id ?? enFnDef?.id
      if (!fnId) continue
      map[fnId] = {
        id: fnId,
        number: footnoteNumbers?.[fnId] ?? 1,
        zh: zhFnDef?.body,
        en: enFnDef?.body,
      }
    }
    return map
  }, [blocks, footnoteNumbers])

  const footnoteLabelWidthClass = React.useMemo(() => {
    const maxNum = footnoteNumbers
      ? Math.max(0, ...Object.values(footnoteNumbers))
      : 0
    if (maxNum >= 100) return 'min-w-9'
    if (maxNum >= 10) return 'min-w-7'
    return 'min-w-5'
  }, [footnoteNumbers])

  const renderFootnoteBody = React.useCallback(
    (content: string) => (
      <InlineMarkdown content={content} inline footnoteNumbers={footnoteNumbers} />
    ),
    [footnoteNumbers],
  )

  const [mounted, setMounted] = React.useState(false)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const pendingAnchorRef = React.useRef<ReadingScrollAnchor | null>(null)
  const activeSwitchCleanupRef = React.useRef<(() => void) | null>(null)

  React.useEffect(() => {
    React.startTransition(() => {
      setMounted(true)
    })
  }, [])

  // Capture the currently viewed block synchronously right before a global view switch
  React.useEffect(() => {
    const onBeforeModeChange = () => {
      const container = containerRef.current
      if (!container) return

      activeSwitchCleanupRef.current?.()
      activeSwitchCleanupRef.current = null

      if (!pendingAnchorRef.current) {
        pendingAnchorRef.current = captureReadingAnchor(container)
      }
      container.dataset.bilingualSwitching = 'true'
    }

    window.addEventListener(BEFORE_BILINGUAL_MODE_CHANGE_EVENT, onBeforeModeChange)
    return () => {
      window.removeEventListener(BEFORE_BILINGUAL_MODE_CHANGE_EVENT, onBeforeModeChange)
      activeSwitchCleanupRef.current?.()
      activeSwitchCleanupRef.current = null
      if (containerRef.current) {
        delete containerRef.current.dataset.bilingualSwitching
      }
    }
  }, [])

  // Restore scroll position synchronously before paint when bilingual mode changes
  useIsomorphicLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return

    const anchor = pendingAnchorRef.current
    pendingAnchorRef.current = null

    if (!anchor) {
      if (container.dataset.bilingualSwitching) {
        delete container.dataset.bilingualSwitching
      }
      return
    }

    alignToReadingAnchor(container, anchor, 0.5)

    let cleanedUp = false
    let reenableRafId: number | undefined
    let stopGuardTimerId: number | undefined
    let observer: ResizeObserver | null = null

    const stopGuard = () => {
      if (stopGuardTimerId !== undefined) {
        window.clearTimeout(stopGuardTimerId)
        stopGuardTimerId = undefined
      }
      observer?.disconnect()
      observer = null
      window.removeEventListener('wheel', stopGuard)
      window.removeEventListener('touchstart', stopGuard)
      window.removeEventListener('pointerdown', stopGuard)
      window.removeEventListener('keydown', onScrollKeyDown)
    }

    const onScrollKeyDown = (event: KeyboardEvent) => {
      if (SCROLL_CANCEL_KEYS.has(event.key)) {
        stopGuard()
      }
    }

    const cleanupAll = () => {
      if (cleanedUp) return
      cleanedUp = true
      if (reenableRafId !== undefined) {
        window.cancelAnimationFrame(reenableRafId)
        reenableRafId = undefined
      }
      stopGuard()
      delete container.dataset.bilingualSwitching
    }

    activeSwitchCleanupRef.current = cleanupAll

    // Re-enable smooth collapse transitions after the switched layout has painted
    reenableRafId = window.requestAnimationFrame(() => {
      reenableRafId = undefined
      delete container.dataset.bilingualSwitching
    })

    // Guard briefly against async layout shifts (e.g., first-time KaTeX/markdown runtime load)
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        alignToReadingAnchor(container, anchor, 1.5)
      })
      observer.observe(container)
      window.addEventListener('wheel', stopGuard, { passive: true, once: true })
      window.addEventListener('touchstart', stopGuard, { passive: true, once: true })
      window.addEventListener('pointerdown', stopGuard, { passive: true, once: true })
      window.addEventListener('keydown', onScrollKeyDown)
      stopGuardTimerId = window.setTimeout(stopGuard, 360)
    }

    return cleanupAll
  }, [mode, fontSize, bilingualLayout, focusMode])

  // Lazily build & register block metadata only when marquee box-selection activates
  const pairedIframes = React.useMemo(
    () => computeThemePairedIframes(blocks),
    [blocks],
  )

  const registerBlockCatalog = pinnedCtx?.registerBlockCatalog
  const marqueeActive = pinnedCtx?.marqueeActive ?? false
  React.useEffect(() => {
    if (!registerBlockCatalog || !marqueeActive) return
    const catalog = new Map<string, PinnedBlockDraft>()
    const calloutLabels: Record<string, string> = {
      note: '提示',
      warning: '注意',
      translator: '译者按',
    }

    blocks.forEach((block, index) => {
      if (pairedIframes.skippedIndices.has(index)) return
      const key = block.id ?? `${block.blockType}-${index}`
      switch (block.blockType) {
        case 'biParagraph': {
          const hasEn = Boolean(block.en && block.en.trim())
          const hasNote = Boolean(block.translatorNote && block.translatorNote.trim())
          const zhFnDef = parseFootnoteDefinition(block.zh)
          const enFnDef = hasEn ? parseFootnoteDefinition(block.en) : null
          if ((zhFnDef || enFnDef) && !hasNote) return

          if (!hasNote) {
            const iframe =
              pairedIframes.mergedByIndex.get(index) ?? resolveStandaloneIframe(block)
            if (iframe) {
              catalog.set(key, {
                blockId: key,
                kind: 'embed',
                label: '交互',
                payload: {
                  kind: 'embed',
                  src: iframe.src,
                  hostname: iframe.hostname ?? null,
                  title: iframe.zhTitle ?? null,
                  enTitle: iframe.enTitle ?? null,
                  height: iframe.height ?? null,
                  isAllowedHost: iframe.isAllowedHost,
                  isCorruptedSrc: iframe.isCorruptedSrc,
                },
              })
              return
            }

            const videos = resolveStandaloneVideos(block)
            if (videos) {
              const englishFirstVideo =
                modeRef.current === 'en' || modeRef.current === 'en-zh'
              const showBothVideoCaptions =
                modeRef.current === 'zh-en' || modeRef.current === 'en-zh'
              videos.forEach((video, videoIdx) => {
                if (video.isCorruptedSrc || !video.src) return
                const videoBlockId = videoIdx === 0 ? key : `${key}-v${videoIdx}`
                const ariaLabel = englishFirstVideo
                  ? (video.enAriaLabel ?? video.zhAriaLabel)
                  : (video.zhAriaLabel ?? video.enAriaLabel)
                const zhCapPlain = video.zhCaption ? stripInlineMarkdown(video.zhCaption) : null
                const enCapPlain = video.enCaption ? stripInlineMarkdown(video.enCaption) : null
                const hasDistinctCap = Boolean(
                  zhCapPlain && enCapPlain && zhCapPlain.trim() !== enCapPlain.trim(),
                )
                const showDistinctBoth =
                  showBothVideoCaptions && (!zhCapPlain || !enCapPlain || hasDistinctCap)
                const primaryCapText = englishFirstVideo
                  ? (enCapPlain ?? zhCapPlain)
                  : (zhCapPlain ?? enCapPlain)
                const secondaryCapText = showDistinctBoth
                  ? englishFirstVideo
                    ? zhCapPlain
                    : enCapPlain
                  : null
                catalog.set(videoBlockId, {
                  blockId: videoBlockId,
                  kind: 'video',
                  label: '视频',
                  payload: {
                    kind: 'video',
                    src: video.src,
                    darkSrc: video.darkSrc ?? null,
                    poster: video.poster ?? null,
                    darkPoster: video.darkPoster ?? null,
                    ariaLabel: ariaLabel ?? null,
                    captionText: primaryCapText,
                    secondaryCaptionText: secondaryCapText,
                    autoPlay: video.autoPlay,
                    loop: video.loop,
                    muted: video.muted,
                    playsInline: video.playsInline,
                    controls: video.controls,
                    isCorruptedSrc: video.isCorruptedSrc,
                  },
                })
              })
              return
            }

            const resolvedFig = resolveStandaloneFigureBlock(block.zh, hasEn ? block.en : null)
            if (resolvedFig) {
              catalog.set(key, {
                blockId: key,
                kind: 'figure',
                label: '插图',
                payload: {
                  kind: 'figure',
                  src: resolvedFig.src,
                  alt: resolvedFig.alt,
                  captionText: resolvedFig.zhCaption
                    ? stripInlineMarkdown(resolvedFig.zhCaption)
                    : null,
                  secondaryCaptionText: resolvedFig.enCaption
                    ? stripInlineMarkdown(resolvedFig.enCaption)
                    : null,
                },
              })
              return
            }
          }

          const hasZh = Boolean(block.zh && block.zh.trim())
          catalog.set(key, {
            blockId: key,
            kind: 'paragraph',
            label: '段落',
            payload: {
              kind: 'paragraph',
              zh: hasZh ? block.zh! : (block.en ?? ''),
              en: hasZh && hasEn ? block.en : null,
              translatorNote: hasNote ? block.translatorNote : null,
            },
          })
          break
        }
        case 'biHeading': {
          const hasZh = Boolean(block.zh && block.zh.trim())
          const hasEn = Boolean(block.en && block.en.trim())
          catalog.set(key, {
            blockId: key,
            kind: 'heading',
            label: '小节',
            payload: {
              kind: 'heading',
              level: block.level || 'h2',
              zh: hasZh ? block.zh! : (block.en ?? ''),
              en: hasZh && hasEn ? block.en : null,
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
              highlightLines: block.highlightLines,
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
          const standaloneCode = extractStandaloneCodeFromCallout(
            block.variant,
            block.zh,
            block.en,
          )
          if (standaloneCode) {
            catalog.set(key, {
              blockId: key,
              kind: 'code',
              label: '代码',
              payload: {
                kind: 'code',
                rawCode: standaloneCode.code,
                language: standaloneCode.language,
                caption: standaloneCode.caption,
              },
            })
            break
          }
          const variant = block.variant || 'note'
          const hasZh = Boolean(block.zh && block.zh.trim())
          const hasEn = Boolean(block.en && block.en.trim())
          catalog.set(key, {
            blockId: key,
            kind: 'callout',
            label: calloutLabels[variant] ?? '提示',
            payload: {
              kind: 'callout',
              variant,
              zh: hasZh ? block.zh! : (block.en ?? ''),
              en: hasZh && hasEn ? block.en : null,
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

    registerBlockCatalog(catalog)
  }, [registerBlockCatalog, marqueeActive, blocks, figures])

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
    const locateBlock = searchParams.get('locateBlock')?.trim() ?? ''
    const term = searchParams.get('term')?.trim() ?? ''
    const termZh = searchParams.get('termZh')?.trim() ?? ''

    if (locateBlock) {
      const targetEl = document.querySelector<HTMLElement>(
        `[data-block-id="${CSS.escape(locateBlock)}"]`,
      )
      // Clean up one-shot query parameter while preserving Next.js history state
      searchParams.delete('locateBlock')
      const nextSearch = searchParams.toString()
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
      window.history.replaceState(window.history.state, '', nextUrl)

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
                if (rect.top < HEADER_SAFE_TOP || rect.top > window.innerHeight * 0.72) {
                  scrollTargetIntoSafeView('auto')
                }
              })
            : null

        window.addEventListener('wheel', markUserInteracted, { passive: true, once: true })
        window.addEventListener('touchstart', markUserInteracted, { passive: true, once: true })
        window.addEventListener('keydown', markUserInteracted, { once: true })

        rafId = window.requestAnimationFrame(() => {
          rafId = window.requestAnimationFrame(() => {
            const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
            if (!userInteracted) {
              scrollTargetIntoSafeView(reducedMotion ? 'auto' : 'smooth')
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

    if (!decodedHash) return

    const scrollToHashTarget = (el: HTMLElement) => {
      el.scrollIntoView({ behavior: 'instant', block: 'start' })
      if (decodedHash.startsWith('fnref-') || decodedHash.startsWith('fn-')) {
        const cls = decodedHash.startsWith('fnref-')
          ? 'lib-fnref-locate-flash'
          : 'lib-term-locate-flash'
        el.classList.remove(cls)
        void el.offsetWidth
        el.classList.add(cls)
        window.setTimeout(() => el.classList.remove(cls), 2600)
      }
    }

    const immediate = document.getElementById(decodedHash)
    if (immediate) {
      if (blocks.length > INITIAL_SSR_BLOCKS || window.scrollY < 16) {
        const rafId = window.requestAnimationFrame(() => scrollToHashTarget(immediate))
        return () => window.cancelAnimationFrame(rafId)
      }
      return
    }

    // Target may live inside an async-hydrating ClientRichMarkdown block (e.g. #fnref-*)
    const root = containerRef.current
    if (!root || typeof MutationObserver === 'undefined') return
    let settled = false
    const observer = new MutationObserver(() => {
      if (settled) return
      const found = document.getElementById(decodedHash)
      if (!found) return
      settled = true
      observer.disconnect()
      scrollToHashTarget(found)
    })
    observer.observe(root, { childList: true, subtree: true })
    const stopTimer = window.setTimeout(() => {
      settled = true
      observer.disconnect()
    }, 3500)
    const cancelOnInteract = () => {
      settled = true
      observer.disconnect()
    }
    window.addEventListener('wheel', cancelOnInteract, { passive: true, once: true })
    window.addEventListener('touchstart', cancelOnInteract, { passive: true, once: true })
    return () => {
      settled = true
      observer.disconnect()
      window.clearTimeout(stopTimer)
      window.removeEventListener('wheel', cancelOnInteract)
      window.removeEventListener('touchstart', cancelOnInteract)
    }
  }, [mounted, blocks, anchors])

  const orderedBlockIndices = React.useMemo(() => {
    const getFootnoteId = (block: ContentBlock | undefined): string | null => {
      if (!block || block.blockType !== 'biParagraph') return null
      if (block.translatorNote && block.translatorNote.trim()) return null
      const zhFn = parseFootnoteDefinition(block.zh)
      if (zhFn) return zhFn.id
      const enFn = block.en && block.en.trim() ? parseFootnoteDefinition(block.en) : null
      return enFn?.id ?? null
    }

    const indices: number[] = []
    let i = 0
    while (i < blocks.length) {
      if (!getFootnoteId(blocks[i])) {
        indices.push(i)
        i += 1
        continue
      }
      const run: { idx: number; num: number }[] = []
      while (i < blocks.length) {
        const currFnId = getFootnoteId(blocks[i])
        if (!currFnId) break
        run.push({
          idx: i,
          num: footnoteNumbers?.[currFnId] ?? Number.MAX_SAFE_INTEGER,
        })
        i += 1
      }
      run.sort((a, b) => a.num - b.num || a.idx - b.idx)
      for (const item of run) {
        indices.push(item.idx)
      }
    }

    return indices
  }, [blocks, footnoteNumbers])

  const visibleCount = mounted ? blocks.length : Math.min(blocks.length, INITIAL_SSR_BLOCKS)

  return (
    <div ref={containerRef} className="bi-article-content relative">
      <FootnotePreviewProvider
        entries={footnoteEntries}
        renderBody={renderFootnoteBody}
      >
      <GlossaryHighlightProvider
        terms={glossaryTerms}
        containerRef={containerRef}
        mounted={mounted}
      >
      {orderedBlockIndices.slice(0, visibleCount).map((index, renderPos) => {
        const block = blocks[index]
        if (!block || pairedIframes.skippedIndices.has(index)) return null
        const key = block.id ?? `${block.blockType}-${index}`

        switch (block.blockType) {
          case 'biParagraph': {
            const hasEn = Boolean(block.en && block.en.trim())
            const hasNote = Boolean(block.translatorNote && block.translatorNote.trim())

            const zhFnDef = parseFootnoteDefinition(block.zh)
            const enFnDef = hasEn ? parseFootnoteDefinition(block.en) : null
            const fnId = zhFnDef?.id ?? enFnDef?.id
            if (fnId && !hasNote) {
              const prevBlock =
                renderPos > 0 ? blocks[orderedBlockIndices[renderPos - 1]!] : undefined
              const prevIsFootnote =
                prevBlock?.blockType === 'biParagraph' &&
                Boolean(
                  parseFootnoteDefinition(prevBlock.zh) || parseFootnoteDefinition(prevBlock.en),
                )
              const prevIsHeading = prevBlock?.blockType === 'biHeading'
              const fnNum = footnoteNumbers?.[fnId] ?? 1
              const hasDistinctEnFn = Boolean(
                enFnDef && (!zhFnDef || enFnDef.body.trim() !== zhFnDef.body.trim()),
              )
              return (
                <FootnoteBlockView
                  key={key}
                  blockId={key}
                  id={fnId}
                  number={fnNum}
                  labelWidthClass={footnoteLabelWidthClass}
                  isFirstInGroup={!prevIsFootnote}
                  showGroupHeading={!prevIsHeading}
                  zhNode={
                    zhFnDef ? (
                      <InlineMarkdown
                        content={zhFnDef.body}
                        inline
                        footnoteNumbers={footnoteNumbers}
                      />
                    ) : undefined
                  }
                  enNode={
                    hasDistinctEnFn && enFnDef ? (
                      <InlineMarkdown
                        content={enFnDef.body}
                        inline
                        footnoteNumbers={footnoteNumbers}
                      />
                    ) : undefined
                  }
                />
              )
            }

            if (!hasNote) {
              const iframe =
                pairedIframes.mergedByIndex.get(index) ?? resolveStandaloneIframe(block)
              if (iframe) {
                const englishFirstIframe = mode === 'en' || mode === 'en-zh'
                const iframeTitle = englishFirstIframe
                  ? (iframe.enTitle ?? iframe.zhTitle)
                  : (iframe.zhTitle ?? iframe.enTitle)
                return (
                  <EmbedFrameView
                    key={key}
                    blockId={key}
                    src={iframe.src}
                    darkSrc={iframe.darkSrc}
                    hostname={iframe.hostname}
                    title={iframeTitle}
                    zhTitle={iframe.zhTitle}
                    enTitle={iframe.enTitle}
                    height={iframe.height}
                    isAllowedHost={iframe.isAllowedHost}
                    isCorruptedSrc={iframe.isCorruptedSrc}
                  />
                )
              }

              const videos = resolveStandaloneVideos(block)
              if (videos) {
                const englishFirstVideo = mode === 'en' || mode === 'en-zh'
                const showBothVideoCaptions = mode === 'zh-en' || mode === 'en-zh'
                const resolveVideoCaptions = (video: ResolvedStandaloneVideo) => {
                  const zhCapPlain = video.zhCaption ? stripInlineMarkdown(video.zhCaption) : null
                  const enCapPlain = video.enCaption ? stripInlineMarkdown(video.enCaption) : null
                  const hasDistinctCap = Boolean(
                    zhCapPlain && enCapPlain && zhCapPlain.trim() !== enCapPlain.trim(),
                  )
                  const showDistinctBoth =
                    showBothVideoCaptions && (!zhCapPlain || !enCapPlain || hasDistinctCap)
                  const primaryMd = englishFirstVideo
                    ? (video.enCaption ?? video.zhCaption)
                    : (video.zhCaption ?? video.enCaption)
                  const secondaryMd = showDistinctBoth
                    ? englishFirstVideo
                      ? video.zhCaption
                      : video.enCaption
                    : undefined
                  const captionText = englishFirstVideo
                    ? (enCapPlain ?? zhCapPlain)
                    : (zhCapPlain ?? enCapPlain)
                  const secondaryCaptionText = showDistinctBoth
                    ? englishFirstVideo
                      ? zhCapPlain
                      : enCapPlain
                    : null
                  return {
                    caption: primaryMd ? <InlineMarkdown content={primaryMd} inline /> : undefined,
                    secondaryCaption: secondaryMd ? (
                      <InlineMarkdown content={secondaryMd} inline />
                    ) : undefined,
                    captionText,
                    secondaryCaptionText,
                  }
                }
                if (videos.length === 1) {
                  const video = videos[0]!
                  const ariaLabel = englishFirstVideo
                    ? (video.enAriaLabel ?? video.zhAriaLabel)
                    : (video.zhAriaLabel ?? video.enAriaLabel)
                  const caps = resolveVideoCaptions(video)
                  return (
                    <VideoBlockView
                      key={key}
                      blockId={key}
                      src={video.src}
                      darkSrc={video.darkSrc}
                      poster={video.poster}
                      darkPoster={video.darkPoster}
                      width={video.width}
                      height={video.height}
                      ariaLabel={ariaLabel}
                      caption={caps.caption}
                      secondaryCaption={caps.secondaryCaption}
                      captionText={caps.captionText}
                      secondaryCaptionText={caps.secondaryCaptionText}
                      autoPlay={video.autoPlay}
                      loop={video.loop}
                      muted={video.muted}
                      playsInline={video.playsInline}
                      controls={video.controls}
                      isCorruptedSrc={video.isCorruptedSrc}
                    />
                  )
                }
                return (
                  <div key={key} className="not-prose my-6 space-y-4 sm:my-8">
                    {videos.map((video, videoIdx) => {
                      const videoBlockId = videoIdx === 0 ? key : `${key}-v${videoIdx}`
                      const ariaLabel = englishFirstVideo
                        ? (video.enAriaLabel ?? video.zhAriaLabel)
                        : (video.zhAriaLabel ?? video.enAriaLabel)
                      const caps = resolveVideoCaptions(video)
                      return (
                        <VideoBlockView
                          key={videoBlockId}
                          blockId={videoBlockId}
                          compact
                          src={video.src}
                          darkSrc={video.darkSrc}
                          poster={video.poster}
                          darkPoster={video.darkPoster}
                          width={video.width}
                          height={video.height}
                          ariaLabel={ariaLabel}
                          caption={caps.caption}
                          secondaryCaption={caps.secondaryCaption}
                          captionText={caps.captionText}
                          secondaryCaptionText={caps.secondaryCaptionText}
                          autoPlay={video.autoPlay}
                          loop={video.loop}
                          muted={video.muted}
                          playsInline={video.playsInline}
                          controls={video.controls}
                          isCorruptedSrc={video.isCorruptedSrc}
                        />
                      )
                    })}
                  </div>
                )
              }

              const resolvedFig = resolveStandaloneFigureBlock(block.zh, hasEn ? block.en : null)
              if (resolvedFig) {
                return (
                  <BilingualFigureView
                    key={key}
                    blockId={key}
                    src={resolvedFig.src}
                    darkSrc={resolvedFig.darkSrc}
                    alt={resolvedFig.alt}
                    enAlt={resolvedFig.enAlt}
                    zhCaptionText={
                      resolvedFig.zhCaption ? stripInlineMarkdown(resolvedFig.zhCaption) : null
                    }
                    enCaptionText={
                      resolvedFig.enCaption ? stripInlineMarkdown(resolvedFig.enCaption) : null
                    }
                    zhCaptionNode={
                      resolvedFig.zhCaption ? (
                        <InlineMarkdown content={resolvedFig.zhCaption} inline />
                      ) : undefined
                    }
                    enCaptionNode={
                      resolvedFig.enCaption ? (
                        <InlineMarkdown content={resolvedFig.enCaption} inline />
                      ) : undefined
                    }
                  />
                )
              }
            }

            const rawZh = block.zh ?? ''
            const rawEn = block.en ?? ''
            const englishFirst = mode === 'en' || mode === 'en-zh'
            const effectiveZh =
              hasEn && englishFirst
                ? resolveDistinctSecondaryMarkdown(rawZh, rawEn)
                : rawZh
            const effectiveEn =
              hasEn && !englishFirst
                ? resolveDistinctSecondaryMarkdown(rawEn, rawZh)
                : rawEn

            const zhHasContent = Boolean(effectiveZh.trim())
            const enHasContent = Boolean(effectiveEn.trim())

            if (!zhHasContent && enHasContent) {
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
            const headingLevel = block.level || 'h2'
            const renderHeadingNode = (rawText: string) => {
              const split = splitHeadingNumber(rawText)
              if (!split) {
                return <InlineMarkdown content={rawText} inline />
              }
              return (
                <>
                  <span
                    className={
                      headingLevel === 'h2'
                        ? 'mr-1.5 font-sans text-[0.82em] font-medium tabular-nums tracking-[0.01em] text-muted-foreground'
                        : 'mr-1 font-sans text-[0.9em] font-medium tabular-nums text-muted-foreground'
                    }
                  >
                    {split.prefix}
                  </span>{' '}
                  <InlineMarkdown content={split.rest} inline />
                </>
              )
            }
            const zhText = block.zh?.trim() || ''
            const enText = block.en?.trim() || ''
            const primaryZh = zhText || enText
            const secondaryEn = zhText && enText && zhText !== enText ? enText : null
            return (
              <BiHeadingView
                key={key}
                blockId={key}
                level={headingLevel}
                zh={primaryZh}
                en={secondaryEn}
                zhNode={renderHeadingNode(primaryZh)}
                enNode={secondaryEn ? renderHeadingNode(secondaryEn) : undefined}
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
                highlightLines={block.highlightLines}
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
            const rawZh = block.zh ?? ''
            const rawEn = block.en ?? ''
            const englishFirst = mode === 'en' || mode === 'en-zh'
            const collapsible = isCollapsibleCalloutBlock(block)
            const standaloneCode = extractStandaloneCodeFromCallout(
              block.variant,
              rawZh,
              rawEn,
              englishFirst,
            )
            if (standaloneCode) {
              return (
                <CodeBlockView
                  key={key}
                  blockId={key}
                  rawCode={standaloneCode.code}
                  language={standaloneCode.language}
                  collapsible={collapsible}
                  collapseTitle={collapsible ? standaloneCode.caption : undefined}
                  caption={collapsible ? undefined : standaloneCode.caption}
                />
              )
            }
            const hasEn = Boolean(rawEn.trim())
            const effectiveZh =
              hasEn && englishFirst
                ? resolveDistinctSecondaryMarkdown(rawZh, rawEn)
                : rawZh
            const effectiveEn =
              hasEn && !englishFirst
                ? resolveDistinctSecondaryMarkdown(rawEn, rawZh)
                : rawEn
            const zhHasContent = Boolean(effectiveZh.trim())
            const enHasContent = Boolean(effectiveEn.trim())
            const zhParts = collapsible
              ? extractCollapsibleCalloutParts(effectiveZh)
              : { summary: null, body: effectiveZh }
            const enParts = collapsible
              ? extractCollapsibleCalloutParts(effectiveEn)
              : { summary: null, body: effectiveEn }
            const summaryZhNode = zhParts.summary ? (
              <InlineMarkdown content={zhParts.summary} inline />
            ) : undefined
            const summaryEnNode = enParts.summary ? (
              <InlineMarkdown content={enParts.summary} inline />
            ) : undefined
            if (!zhHasContent && enHasContent) {
              return (
                <BiCalloutView
                  key={key}
                  blockId={key}
                  variant={block.variant || 'note'}
                  collapsible={collapsible}
                  summaryZhNode={summaryEnNode}
                  hasEn={false}
                  pinContent={{
                    zh: effectiveEn,
                    en: null,
                  }}
                  zhNode={
                    <InlineMarkdown
                      content={enParts.body || effectiveEn}
                      footnoteNumbers={footnoteNumbers}
                    />
                  }
                />
              )
            }
            return (
              <BiCalloutView
                key={key}
                blockId={key}
                variant={block.variant || 'note'}
                collapsible={collapsible}
                summaryZhNode={summaryZhNode}
                summaryEnNode={summaryEnNode}
                hasEn={enHasContent}
                pinContent={{
                  zh: effectiveZh,
                  en: enHasContent ? effectiveEn : null,
                }}
                zhNode={
                  <InlineMarkdown
                    content={zhParts.body || effectiveZh}
                    footnoteNumbers={footnoteNumbers}
                  />
                }
                enNode={
                  enHasContent ? (
                    <InlineMarkdown
                      content={enParts.body || effectiveEn}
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
      </FootnotePreviewProvider>
    </div>
  )
}
