import type * as React from 'react'
import type { Components } from 'react-markdown'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkCjkFriendly from 'remark-cjk-friendly'
import remarkCjkFriendlyGfmStrikethrough from 'remark-cjk-friendly-gfm-strikethrough'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'

import { normalizeMarkdownEmphasis } from '@/lib/markdown'
import { cn } from '@/lib/utils'

type ReactMarkdownProps = React.ComponentProps<typeof ReactMarkdown>
type RemarkPlugins = NonNullable<ReactMarkdownProps['remarkPlugins']>
type RehypePlugins = NonNullable<ReactMarkdownProps['rehypePlugins']>

interface InlineMarkdownProps {
  content: string
  className?: string
  /**
   * Renders without block-level `<p>` / prose wrappers so inline Markdown
   * (such as `` `tsc` `` or `*emphasis*`) can be embedded inside headings.
   */
  inline?: boolean
}

const MARKDOWN_SYNTAX_RE =
  /[\n*_`[\]$~\\<>#|]|(?:^|\s)(?:[-+]|\d+[.)])\s|https?:\/\/|www\./
const GFM_FEATURE_RE = /[~|]|https?:\/\/|www\.|^\s*[-*+]\s+\[[ xX]\]/m
const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffef]/

const EMPTY_REHYPE_PLUGINS: RehypePlugins = []
const REHYPE_KATEX_PLUGINS: RehypePlugins = [
  [rehypeKatex, { throwOnError: false, strict: false }],
]

const REMARK_PLUGIN_CACHE = new Map<number, RemarkPlugins>()

function getRemarkPlugins(
  hasGfm: boolean,
  hasCjkEmphasis: boolean,
  hasMath: boolean,
): RemarkPlugins {
  const key = (hasGfm ? 1 : 0) | (hasCjkEmphasis ? 2 : 0) | (hasMath ? 4 : 0)
  const cached = REMARK_PLUGIN_CACHE.get(key)
  if (cached) return cached

  const plugins: RemarkPlugins = []
  if (hasGfm) plugins.push(remarkGfm)
  if (hasCjkEmphasis) {
    plugins.push(remarkCjkFriendly)
    if (hasGfm) plugins.push(remarkCjkFriendlyGfmStrikethrough)
  }
  if (hasMath) plugins.push(remarkMath)

  REMARK_PLUGIN_CACHE.set(key, plugins)
  return plugins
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

const INLINE_BASE_CLASS =
  '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.88em] [&_code]:font-medium'

const BLOCK_BASE_CLASS = cn(
  'bi-prose prose prose-zinc dark:prose-invert max-w-none',
  'prose-p:leading-[1.85] prose-p:my-2',
  'prose-strong:font-semibold prose-strong:text-foreground',
  'prose-a:font-normal prose-a:text-primary prose-a:underline prose-a:decoration-primary/35 prose-a:underline-offset-4 hover:prose-a:decoration-primary',
  'prose-code:before:content-none prose-code:after:content-none prose-code:rounded-[5px] prose-code:bg-muted/80 prose-code:px-1.5 prose-code:py-[2px] prose-code:font-mono prose-code:text-[0.875em] prose-code:font-normal prose-code:text-foreground/90',
  'prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5',
  'prose-blockquote:border-l-2 prose-blockquote:border-border prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-muted-foreground',
  'prose-table:text-sm prose-th:border prose-th:border-border prose-th:bg-muted/50 prose-th:px-3 prose-th:py-1.5 prose-td:border prose-td:border-border prose-td:px-3 prose-td:py-1.5',
)

export function InlineMarkdown({ content, className, inline = false }: InlineMarkdownProps) {
  if (!content) {
    return inline ? <span className={cn(INLINE_BASE_CLASS, className)} /> : null
  }

  // Fast path: plain text with no Markdown syntax skips unified/remark/rehype completely
  if (!MARKDOWN_SYNTAX_RE.test(content)) {
    if (inline) {
      return <span className={cn(INLINE_BASE_CLASS, className)}>{content}</span>
    }
    return (
      <div className={cn(BLOCK_BASE_CLASS, className)}>
        <p>{content}</p>
      </div>
    )
  }

  const normalized = normalizeMarkdownEmphasis(content)
  const hasMath = normalized.includes('$')
  const hasGfm = GFM_FEATURE_RE.test(normalized)
  const hasCjkEmphasis = /[*_~]/.test(normalized) && CJK_RE.test(normalized)

  const remarkPlugins = getRemarkPlugins(hasGfm, hasCjkEmphasis, hasMath)
  const rehypePlugins = hasMath ? REHYPE_KATEX_PLUGINS : EMPTY_REHYPE_PLUGINS

  if (inline) {
    return (
      <span className={cn(INLINE_BASE_CLASS, className)}>
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
          components={INLINE_COMPONENTS}
        >
          {normalized}
        </ReactMarkdown>
      </span>
    )
  }

  return (
    <div className={cn(BLOCK_BASE_CLASS, className)}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={BLOCK_COMPONENTS}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  )
}
