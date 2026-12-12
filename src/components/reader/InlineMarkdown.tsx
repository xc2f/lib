import Link from 'next/link'
import * as React from 'react'

import { ClientRichMarkdown } from '@/components/reader/ClientRichMarkdown'
import { normalizeMarkdownEmphasis } from '@/lib/markdown'
import { cn } from '@/lib/utils'

interface InlineMarkdownProps {
  content: string
  className?: string
  /**
   * Renders without block-level `<p>` / prose wrappers so inline Markdown
   * (such as `` `tsc` `` or `*emphasis*`) can be embedded inside headings.
   */
  inline?: boolean
}

const NEEDS_FULL_MARKDOWN_RE =
  /[\n$<>]|!\[|^\s*(?:[-*+]\s|\d+[.)]\s|#{1,6}\s|>\s)|\|.*\|/

const INLINE_TOKEN_RE =
  /(`+)([^`]+?)\1|\[([^\]]+)\]\(([^)\s]+(?:\s+"[^"]*")?)\)|\*\*\*([^*\n]+?)\*\*\*|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*|~~([^~\n]+?)~~|\\([\\`*_{}[\]()#+\-.!~])/g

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

function renderSimpleInline(text: string, depth = 0): React.ReactNode {
  if (!text || depth > 3) return text
  if (!/[`[\]*~\\]/.test(text)) return text

  const nodes: React.ReactNode[] = []
  let lastIndex = 0
  let keyIdx = 0

  for (const match of text.matchAll(INLINE_TOKEN_RE)) {
    const matchIndex = match.index ?? 0
    if (matchIndex > lastIndex) {
      nodes.push(text.slice(lastIndex, matchIndex))
    }

    const [
      ,
      codeTicks,
      codeBody,
      linkText,
      linkDestRaw,
      boldItalic,
      bold,
      italic,
      strike,
      escaped,
    ] = match

    if (codeTicks && codeBody !== undefined) {
      nodes.push(<code key={keyIdx++}>{codeBody.trim()}</code>)
    } else if (linkText !== undefined && linkDestRaw !== undefined) {
      const href = linkDestRaw.replace(/\s+"[^"]*"$/, '').trim()
      if (href.startsWith('/')) {
        nodes.push(
          <Link key={keyIdx++} href={href} prefetch={false}>
            {renderSimpleInline(linkText, depth + 1)}
          </Link>,
        )
      } else {
        const isExternal = href.startsWith('http')
        nodes.push(
          <a
            key={keyIdx++}
            href={href}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
          >
            {renderSimpleInline(linkText, depth + 1)}
          </a>,
        )
      }
    } else if (boldItalic !== undefined) {
      nodes.push(
        <strong key={keyIdx++}>
          <em>{renderSimpleInline(boldItalic, depth + 1)}</em>
        </strong>,
      )
    } else if (bold !== undefined) {
      nodes.push(<strong key={keyIdx++}>{renderSimpleInline(bold, depth + 1)}</strong>)
    } else if (italic !== undefined) {
      nodes.push(<em key={keyIdx++}>{renderSimpleInline(italic, depth + 1)}</em>)
    } else if (strike !== undefined) {
      nodes.push(<del key={keyIdx++}>{renderSimpleInline(strike, depth + 1)}</del>)
    } else if (escaped !== undefined) {
      nodes.push(escaped)
    }

    lastIndex = matchIndex + match[0].length
  }

  if (lastIndex === 0) return text
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }
  return nodes
}

export function InlineMarkdown({ content, className, inline = false }: InlineMarkdownProps) {
  if (!content) {
    return inline ? <span className={cn(INLINE_BASE_CLASS, className)} /> : null
  }

  const normalized = normalizeMarkdownEmphasis(content)
  const wrapperClassName = inline
    ? cn(INLINE_BASE_CLASS, className)
    : cn(BLOCK_BASE_CLASS, className)

  // Fast server-side path: zero unified/remark/rehype/katex overhead
  if (!NEEDS_FULL_MARKDOWN_RE.test(normalized)) {
    const rendered = renderSimpleInline(normalized)
    if (inline) {
      return <span className={wrapperClassName}>{rendered}</span>
    }
    return (
      <div className={wrapperClassName}>
        <p>{rendered}</p>
      </div>
    )
  }

  // Complex blocks (LaTeX math, multi-line lists, tables, blockquotes) hydrate on the client
  const fallback = inline ? (
    renderSimpleInline(normalized)
  ) : (
    <p className="whitespace-pre-line">{normalized}</p>
  )

  return (
    <ClientRichMarkdown
      content={normalized}
      wrapperClassName={wrapperClassName}
      inline={inline}
      fallback={fallback}
    />
  )
}
