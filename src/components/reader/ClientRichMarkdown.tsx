'use client'

import * as React from 'react'
import type { Components } from 'react-markdown'

interface ClientRichMarkdownProps {
  content: string
  wrapperClassName: string
  inline?: boolean
  fallback: React.ReactNode
}

type LoadedMarkdownRuntime = {
  ReactMarkdown: typeof import('react-markdown').default
  remarkGfm: typeof import('remark-gfm').default
  remarkCjkFriendly: typeof import('remark-cjk-friendly').default
  remarkCjkFriendlyGfmStrikethrough: typeof import('remark-cjk-friendly-gfm-strikethrough').default
  remarkMath: typeof import('remark-math').default
  rehypeKatex: typeof import('rehype-katex').default
}

let runtimePromise: Promise<LoadedMarkdownRuntime> | null = null

function loadMarkdownRuntime(): Promise<LoadedMarkdownRuntime> {
  if (!runtimePromise) {
    runtimePromise = Promise.all([
      import('react-markdown'),
      import('remark-gfm'),
      import('remark-cjk-friendly'),
      import('remark-cjk-friendly-gfm-strikethrough'),
      import('remark-math'),
      import('rehype-katex'),
    ]).then(([rm, gfm, cjk, cjkStrike, math, katex]) => ({
      ReactMarkdown: rm.default,
      remarkGfm: gfm.default,
      remarkCjkFriendly: cjk.default,
      remarkCjkFriendlyGfmStrikethrough: cjkStrike.default,
      remarkMath: math.default,
      rehypeKatex: katex.default,
    }))
  }
  return runtimePromise
}

const AnchorComponent: Components['a'] = ({ href, children, ...props }) => {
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

const INLINE_COMPONENTS: Components = {
  p: ({ children }) => <>{children}</>,
  a: AnchorComponent,
}

const BLOCK_COMPONENTS: Components = {
  a: AnchorComponent,
}

export function ClientRichMarkdown({
  content,
  wrapperClassName,
  inline = false,
  fallback,
}: ClientRichMarkdownProps) {
  const [runtime, setRuntime] = React.useState<LoadedMarkdownRuntime | null>(null)

  React.useEffect(() => {
    let cancelled = false
    void loadMarkdownRuntime()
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
  }, [])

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

  const hasMath = content.includes('$')
  const remarkPlugins = hasMath
    ? [remarkGfm, remarkCjkFriendly, remarkCjkFriendlyGfmStrikethrough, remarkMath]
    : [remarkGfm, remarkCjkFriendly, remarkCjkFriendlyGfmStrikethrough]

  const rehypePlugins = hasMath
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
