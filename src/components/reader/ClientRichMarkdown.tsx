'use client'

import Link from 'next/link'
import * as React from 'react'
import type { Components } from 'react-markdown'

import { FigureBlockView } from '@/components/reader/FigureBlockView'
import { FootnoteRefLink } from '@/components/reader/FootnoteAnchor'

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

const ImageComponent: Components['img'] = ({ node: _node, src, alt, ...props }) => {
  if (!src) return null
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt ?? ''}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="my-4 max-h-[540px] max-w-full rounded-lg border border-border/60 object-contain"
      {...props}
    />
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

const INLINE_COMPONENTS: Components = {
  p: ({ children }) => <>{children}</>,
  a: AnchorComponent,
  img: ImageComponent,
}

const BLOCK_COMPONENTS: Components = {
  p: ParagraphComponent,
  a: AnchorComponent,
  img: ImageComponent,
}

export function ClientRichMarkdown({
  content,
  wrapperClassName,
  inline = false,
  fallback,
}: ClientRichMarkdownProps) {
  const hasMath = content.includes('$')
  const [runtime, setRuntime] = React.useState<LoadedMarkdownRuntime | null>(() =>
    getCachedMarkdownRuntime(hasMath),
  )

  React.useEffect(() => {
    const cached = getCachedMarkdownRuntime(hasMath)
    if (cached) {
      setRuntime((prev) => (prev ? prev : cached))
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
  }, [hasMath])

  if (!runtime) {
    if (inline) {
      return <span className={wrapperClassName}>{fallback}</span>
    }
    return <div className={wrapperClassName}>{fallback}</div>
  }

  const {
    ReactMarkdown,
    remarkGfm,
    remarkCjkFriendly,
    remarkCjkFriendlyGfmStrikethrough,
    remarkMath,
    rehypeKatex,
  } = runtime

  const remarkPlugins =
    hasMath && remarkMath
      ? [remarkGfm, remarkCjkFriendly, remarkCjkFriendlyGfmStrikethrough, remarkMath]
      : [remarkGfm, remarkCjkFriendly, remarkCjkFriendlyGfmStrikethrough]

  const rehypePlugins =
    hasMath && rehypeKatex
      ? ([[rehypeKatex, { throwOnError: false, strict: false }]] as React.ComponentProps<
          typeof ReactMarkdown
        >['rehypePlugins'])
      : undefined

  if (inline) {
    return (
      <span className={wrapperClassName}>
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
          components={INLINE_COMPONENTS}
        >
          {content}
        </ReactMarkdown>
      </span>
    )
  }

  return (
    <div className={wrapperClassName}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={BLOCK_COMPONENTS}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
