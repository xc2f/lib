'use client'

import Link from 'next/link'
import * as React from 'react'
import type { Components } from 'react-markdown'

import { FigureBlockView, ImageLightbox } from '@/components/reader/FigureBlockView'
import { FootnoteRefLink } from '@/components/reader/FootnoteAnchor'
import { observeNearViewport } from '@/lib/lazyViewport'
import { stripInlinePlaceholderImages } from '@/lib/markdown'
import {
  pauseOtherAudioElements,
  rehypeAudioTableColspan,
  remarkSafeAudio,
} from '@/lib/markdownAudio'
import { cn } from '@/lib/utils'

interface ClientRichMarkdownProps {
  content: string
  wrapperClassName: string
  inline?: boolean
  fallback: React.ReactNode
}

type BaseMarkdownRuntime = {
  ReactMarkdown: typeof import('react-markdown').default
  remarkGfm: typeof import('remark-gfm').default
  remarkCjkFriendly: typeof import('remark-cjk-friendly').default
  remarkCjkFriendlyGfmStrikethrough: typeof import('remark-cjk-friendly-gfm-strikethrough').default
}

type MathMarkdownRuntime = {
  remarkMath: typeof import('remark-math').default
  rehypeKatex: typeof import('rehype-katex').default
}

type LoadedMarkdownRuntime = BaseMarkdownRuntime & Partial<MathMarkdownRuntime>

let baseRuntimePromise: Promise<BaseMarkdownRuntime> | null = null
let mathRuntimePromise: Promise<MathMarkdownRuntime> | null = null
let cachedBaseRuntime: BaseMarkdownRuntime | null = null
let cachedMathRuntime: MathMarkdownRuntime | null = null

function getCachedMarkdownRuntime(needsMath: boolean): LoadedMarkdownRuntime | null {
  if (typeof window === 'undefined' || !cachedBaseRuntime) return null
  if (!needsMath) return cachedBaseRuntime
  if (!cachedMathRuntime) return null
  return { ...cachedBaseRuntime, ...cachedMathRuntime }
}

function loadBaseRuntime(): Promise<BaseMarkdownRuntime> {
  if (!baseRuntimePromise) {
    baseRuntimePromise = Promise.all([
      import('react-markdown'),
      import('remark-gfm'),
      import('remark-cjk-friendly'),
      import('remark-cjk-friendly-gfm-strikethrough'),
    ]).then(([rm, gfm, cjk, cjkStrike]) => {
      cachedBaseRuntime = {
        ReactMarkdown: rm.default,
        remarkGfm: gfm.default,
        remarkCjkFriendly: cjk.default,
        remarkCjkFriendlyGfmStrikethrough: cjkStrike.default,
      }
      return cachedBaseRuntime
    })
  }
  return baseRuntimePromise
}

function loadMathRuntime(): Promise<MathMarkdownRuntime> {
  if (!mathRuntimePromise) {
    mathRuntimePromise = Promise.all([
      import('remark-math'),
      import('rehype-katex'),
      import('@/lib/katex-css'),
    ]).then(([math, katex]) => {
      cachedMathRuntime = {
        remarkMath: math.default,
        rehypeKatex: katex.default,
      }
      return cachedMathRuntime
    })
  }
  return mathRuntimePromise
}

function loadMarkdownRuntime(needsMath: boolean): Promise<LoadedMarkdownRuntime> {
  if (!needsMath) {
    return loadBaseRuntime()
  }
  return Promise.all([loadBaseRuntime(), loadMathRuntime()]).then(([base, math]) => ({
    ...base,
    ...math,
  }))
}

const AnchorComponent: Components['a'] = ({ node: _node, href, children, ...props }) => {
  if (href?.startsWith('#fn-')) {
    const fnId = href.slice('#fn-'.length)
    const label = typeof children === 'string' ? children : ''
    const numMatch = label.match(/^\[\^(\d+)\]$/)
    if (fnId && numMatch) {
      return <FootnoteRefLink id={fnId} number={numMatch[1]!} />
    }
  }
  if (href?.startsWith('/')) {
    return (
      <Link href={href} prefetch={false} {...props}>
        {children}
      </Link>
    )
  }
  const isExternal = href?.startsWith('http')
  return (
    <a
      href={href}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'noopener noreferrer' : undefined}
      {...props}
    >
      {children}
    </a>
  )
}

const ImageComponent: Components['img'] = ({
  node: _node,
  src,
  alt,
  onClick,
  ...props
}) => {
  const [zoomed, setZoomed] = React.useState(false)
  const handleClose = React.useCallback(() => setZoomed(false), [])

  if (!src || typeof src !== 'string') return null
  const isSvg = /(?:^data:image\/svg\+xml\b|\.svg(?:$|[?#]))/i.test(src.trim())

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt ?? ''}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onClick={(e) => {
          onClick?.(e)
          if (e.defaultPrevented) return
          if (e.currentTarget.closest('a')) return
          e.stopPropagation()
          setZoomed(true)
        }}
        className={cn(
          'my-4 max-h-[540px] max-w-full cursor-zoom-in rounded-lg border border-border/60 object-contain',
          isSvg && 'dark:bg-[#f4f1ea] dark:p-2',
        )}
        {...props}
      />
      {zoomed && (
        <ImageLightbox src={src} alt={alt ?? ''} onClose={handleClose} />
      )}
    </>
  )
}

const ParagraphComponent: Components['p'] = ({ children }) => {
  const nodes = React.Children.toArray(children).filter((child) => {
    if (typeof child === 'string') return child.trim().length > 0
    if (React.isValidElement(child) && child.type === 'br') return false
    return true
  })

  if (nodes.length >= 1 && nodes.length <= 2) {
    const first = nodes[0]
    if (
      React.isValidElement<{ src?: string; alt?: string }>(first) &&
      (first.type === ImageComponent || first.type === 'img') &&
      typeof first.props.src === 'string' &&
      first.props.src.length > 0
    ) {
      const second = nodes[1]
      const isEmphasisCaption =
        second !== undefined &&
        React.isValidElement<{ children?: React.ReactNode }>(second) &&
        (second.type === 'em' || second.type === 'strong')

      if (nodes.length === 1 || isEmphasisCaption) {
        return (
          <FigureBlockView
            src={first.props.src}
            alt={first.props.alt ?? ''}
            caption={isEmphasisCaption ? second.props.children : undefined}
          />
        )
      }
    }
  }

  return <p>{children}</p>
}

const TableComponent: Components['table'] = ({
  node: _node,
  children,
  className,
  ...props
}) => (
  <div className="my-3 w-full max-w-full overflow-x-auto overscroll-x-contain">
    <table className={cn('!my-0 w-full', className)} {...props}>
      {children}
    </table>
  </div>
)

const AudioComponent: Components['audio'] = ({
  node: _node,
  src,
  preload,
  className,
  onPlay,
  ...props
}) => {
  if (!src || typeof src !== 'string') return null
  return (
    <audio
      controls
      preload={preload ?? 'none'}
      src={src}
      onPlay={(e) => {
        onPlay?.(e)
        if (typeof document !== 'undefined') {
          pauseOtherAudioElements(
            e.currentTarget,
            document.querySelectorAll('audio'),
          )
        }
      }}
      className={cn('my-1 block h-9 w-full min-w-[200px] max-w-full rounded-lg', className)}
      {...props}
    />
  )
}

const INLINE_COMPONENTS: Components = {
  p: ({ children }) => <>{children}</>,
  a: AnchorComponent,
  img: ImageComponent,
  audio: AudioComponent,
}

const BLOCK_COMPONENTS: Components = {
  p: ParagraphComponent,
  a: AnchorComponent,
  img: ImageComponent,
  table: TableComponent,
  audio: AudioComponent,
}

const MATH_DELIM_RE = /\$\$[\s\S]+?\$\$|(?<!\\)(?:\\\\)*\$[^$\n]+?(?<!\\)\$/
const HYDRATE_RICH_MARKDOWN_EVENT = 'lib:hydrate-rich-markdown'

let contentReadyRafId: number | null = null
function scheduleContentReadyNotify() {
  if (typeof window === 'undefined' || contentReadyRafId !== null) return
  contentReadyRafId = window.requestAnimationFrame(() => {
    contentReadyRafId = null
    window.dispatchEvent(new CustomEvent('lib:content-ready'))
  })
}

function ClientRichMarkdownInner({
  content,
  wrapperClassName,
  inline = false,
  fallback,
}: ClientRichMarkdownProps) {
  const hasMath = MATH_DELIM_RE.test(content)
  const wrapperRef = React.useRef<HTMLDivElement | null>(null)
  const inlineRef = React.useRef<HTMLSpanElement | null>(null)
  const [shouldHydrate, setShouldHydrate] = React.useState(inline)
  const [runtime, setRuntime] = React.useState<LoadedMarkdownRuntime | null>(() =>
    inline ? getCachedMarkdownRuntime(hasMath) : null,
  )
  const notifiedHydratedRef = React.useRef(Boolean(runtime))

  React.useEffect(() => {
    if (shouldHydrate) return
    const hydrate = () => setShouldHydrate(true)
    const el = inline ? inlineRef.current : wrapperRef.current
    const stopViewport = observeNearViewport(el, hydrate, '600px 0px')
    window.addEventListener(HYDRATE_RICH_MARKDOWN_EVENT, hydrate)

    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    let idleId: number | null = null
    let timerId: number | null = null
    if (typeof idleWin.requestIdleCallback === 'function') {
      idleId = idleWin.requestIdleCallback(hydrate, { timeout: 1500 })
    } else {
      timerId = window.setTimeout(hydrate, 600)
    }

    return () => {
      stopViewport()
      window.removeEventListener(HYDRATE_RICH_MARKDOWN_EVENT, hydrate)
      if (idleId !== null) idleWin.cancelIdleCallback?.(idleId)
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [shouldHydrate, inline])

  React.useEffect(() => {
    if (!shouldHydrate) return
    const cached = getCachedMarkdownRuntime(hasMath)
    if (cached) {
      setRuntime((prev) =>
        prev && (!hasMath || (prev.remarkMath && prev.rehypeKatex)) ? prev : cached,
      )
      return
    }
    let cancelled = false
    void loadMarkdownRuntime(hasMath)
      .then((loaded) => {
        if (!cancelled) {
          setRuntime(loaded)
        }
      })
      .catch(() => {
        // Keep fallback on error
      })

    return () => {
      cancelled = true
    }
  }, [shouldHydrate, hasMath])

  // Notify annotation & TOC listeners once a deferred block finishes hydrating
  React.useEffect(() => {
    if (!runtime || notifiedHydratedRef.current) return
    notifiedHydratedRef.current = true
    scheduleContentReadyNotify()
  }, [runtime])

  const remarkPlugins = React.useMemo(() => {
    if (!runtime) return undefined
    const {
      remarkGfm,
      remarkCjkFriendly,
      remarkCjkFriendlyGfmStrikethrough,
      remarkMath,
    } = runtime
    return hasMath && remarkMath
      ? [
          remarkGfm,
          remarkCjkFriendly,
          remarkCjkFriendlyGfmStrikethrough,
          remarkMath,
          remarkSafeAudio,
        ]
      : [remarkGfm, remarkCjkFriendly, remarkCjkFriendlyGfmStrikethrough, remarkSafeAudio]
  }, [runtime, hasMath])

  const rehypePlugins = React.useMemo(() => {
    if (!runtime) return undefined
    const plugins: NonNullable<
      React.ComponentProps<typeof runtime.ReactMarkdown>['rehypePlugins']
    > = [rehypeAudioTableColspan]
    if (hasMath && runtime.rehypeKatex) {
      plugins.push([runtime.rehypeKatex, { throwOnError: false, strict: false }])
    }
    return plugins
  }, [runtime, hasMath])

  if (!runtime) {
    if (inline) {
      return (
        <span ref={inlineRef} data-rich-markdown-pending="1" className={wrapperClassName}>
          {fallback}
        </span>
      )
    }
    return (
      <div ref={wrapperRef} data-rich-markdown-pending="1" className={wrapperClassName}>
        {fallback}
      </div>
    )
  }

  const { ReactMarkdown } = runtime
  const cleanContent = stripInlinePlaceholderImages(content)

  if (inline) {
    return (
      <span ref={inlineRef} className={wrapperClassName}>
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
          components={INLINE_COMPONENTS}
        >
          {cleanContent}
        </ReactMarkdown>
      </span>
    )
  }

  return (
    <div ref={wrapperRef} className={wrapperClassName}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={BLOCK_COMPONENTS}
      >
        {cleanContent}
      </ReactMarkdown>
    </div>
  )
}

export const ClientRichMarkdown = React.memo(ClientRichMarkdownInner)
