import Link from 'next/link'
import * as React from 'react'

import { ClientRichMarkdown } from '@/components/reader/ClientRichMarkdown'
import { FootnoteRefLink } from '@/components/reader/FootnoteAnchor'
import {
  escapeNonMathDollars,
  INLINE_MARKDOWN_TOKEN_RE,
  normalizeLatexDelimiters,
  normalizeMarkdownEmphasis,
} from '@/lib/markdown'
import { cn } from '@/lib/utils'

interface InlineMarkdownProps {
  content: string
  className?: string
  /**
   * Renders without block-level `<p>` / prose wrappers so inline Markdown
   * (such as `` `tsc` `` or `*emphasis*`) can be embedded inside headings.
   */
  inline?: boolean
  footnoteNumbers?: Record<string, number>
}

const NEEDS_FULL_MARKDOWN_RE =
  /[\n<>]|\$\$[\s\S]+?\$\$|(?<!\\)(?:\\\\)*\$[^$\n]+?(?<!\\)\$|!\[|^\s*(?:[-*+]\s|\d+[.)]\s|#{1,6}\s|>\s)|\|.*\|/

const INLINE_BASE_CLASS =
  'lib-rich-links [&_code]:rounded [&_code]:border [&_code]:border-border/80 [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.88em] [&_code]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:decoration-primary/35 [&_a]:decoration-[1px] [&_a]:underline-offset-[3px] [&_a]:transition-colors hover:[&_a]:decoration-primary [&_a_code]:text-primary'

const BLOCK_BASE_CLASS = cn(
  'bi-prose prose prose-zinc dark:prose-invert max-w-none',
  'prose-p:leading-[1.85] prose-p:my-2',
  'prose-strong:font-semibold prose-strong:text-foreground',
  'prose-a:font-normal prose-a:text-primary prose-a:underline prose-a:decoration-primary/35 prose-a:decoration-[1px] prose-a:underline-offset-[3px] prose-a:transition-colors hover:prose-a:decoration-primary [&_a_code]:text-primary',
  'prose-code:before:content-none prose-code:after:content-none prose-code:rounded-[5px] prose-code:bg-muted/80 prose-code:px-1.5 prose-code:py-[2px] prose-code:font-mono prose-code:text-[0.875em] prose-code:font-normal prose-code:text-foreground/90',
  'prose-pre:rounded-lg prose-pre:border prose-pre:border-border/80 prose-pre:bg-muted/45 prose-pre:px-3.5 prose-pre:py-2.5 prose-pre:text-[13px] prose-pre:leading-[1.7] prose-pre:text-foreground/90 dark:prose-pre:bg-muted/35',
  '[&_pre_code]:rounded-none [&_pre_code]:border-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[inherit] [&_pre_code]:text-inherit',
  'prose-ul:my-0 prose-ol:my-0 prose-li:my-1 [&_li>p]:my-0',
  'prose-blockquote:border-l-2 prose-blockquote:border-border prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-muted-foreground',
  'prose-table:text-[13.5px] prose-table:leading-[1.65] [&_table]:tabular-nums prose-th:min-w-[6.5rem] prose-th:border prose-th:border-border/80 prose-th:bg-muted/40 prose-th:px-3 prose-th:py-2 prose-th:text-left prose-th:text-[13px] prose-th:font-medium prose-th:text-foreground/85 prose-th:align-top prose-td:min-w-[6.5rem] prose-td:border prose-td:border-border/80 prose-td:px-3 prose-td:py-2 prose-td:align-top [&_td_code]:text-[0.85em] [&_th_code]:text-[0.85em]',
)

function renderSimpleInline(
  text: string,
  footnoteNumbers?: Record<string, number>,
  depth = 0,
): React.ReactNode {
  if (!text || depth > 3) return text
  if (!/[`[\]*~\\]|https?:\/\//.test(text)) return text

  const nodes: React.ReactNode[] = []
  let lastIndex = 0
  let keyIdx = 0

  for (const match of text.matchAll(INLINE_MARKDOWN_TOKEN_RE)) {
    const matchIndex = match.index ?? 0
    if (matchIndex > lastIndex) {
      nodes.push(text.slice(lastIndex, matchIndex))
    }

    const [
      ,
      codeTicks,
      codeBody,
      footnoteId,
      linkText,
      linkDestRaw,
      bareUrl,
      boldItalic,
      bold,
      italic,
      strike,
      escaped,
    ] = match

    if (codeTicks && codeBody !== undefined) {
      nodes.push(<code key={keyIdx++}>{codeBody.trim()}</code>)
    } else if (footnoteId !== undefined) {
      const isLineStartDef =
        matchIndex === 0 && text[matchIndex + match[0].length] === ':'
      const fnNum = !isLineStartDef ? footnoteNumbers?.[footnoteId] : undefined
      if (fnNum !== undefined) {
        nodes.push(<FootnoteRefLink key={keyIdx++} id={footnoteId} number={fnNum} />)
      } else {
        nodes.push(match[0])
      }
    } else if (linkText !== undefined && linkDestRaw !== undefined) {
      const href = linkDestRaw.replace(/\s+"[^"]*"$/, '').trim()
      if (href.startsWith('/')) {
        nodes.push(
          <Link key={keyIdx++} href={href} prefetch={false}>
            {renderSimpleInline(linkText, footnoteNumbers, depth + 1)}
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
            {renderSimpleInline(linkText, footnoteNumbers, depth + 1)}
          </a>,
        )
      }
    } else if (bareUrl !== undefined) {
      const cleaned = bareUrl.replace(/[.,;:!?]+$/, '')
      const trailing = bareUrl.slice(cleaned.length)
      nodes.push(
        <a
          key={keyIdx++}
          href={cleaned}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all"
        >
          {cleaned}
        </a>,
      )
      if (trailing) {
        nodes.push(trailing)
      }
    } else if (boldItalic !== undefined) {
      nodes.push(
        <strong key={keyIdx++}>
          <em>{renderSimpleInline(boldItalic, footnoteNumbers, depth + 1)}</em>
        </strong>,
      )
    } else if (bold !== undefined) {
      nodes.push(
        <strong key={keyIdx++}>{renderSimpleInline(bold, footnoteNumbers, depth + 1)}</strong>,
      )
    } else if (italic !== undefined) {
      nodes.push(
        <em key={keyIdx++}>{renderSimpleInline(italic, footnoteNumbers, depth + 1)}</em>,
      )
    } else if (strike !== undefined) {
      nodes.push(
        <del key={keyIdx++}>{renderSimpleInline(strike, footnoteNumbers, depth + 1)}</del>,
      )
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

function replaceKnownFootnoteRefs(
  markdown: string,
  footnoteNumbers?: Record<string, number>,
): string {
  if (!footnoteNumbers || !markdown.includes('[^')) return markdown
  return markdown.replace(
    /(`+)([^`]+?)\1|\[\^([^\s\]]+)\]/g,
    (full, ticks, _body, fnId, offset: number, source: string) => {
      if (ticks) return full
      const isLineStartDef =
        (offset === 0 || source[offset - 1] === '\n') &&
        source[offset + full.length] === ':'
      if (isLineStartDef) return full
      const num = fnId ? footnoteNumbers[fnId] : undefined
      if (num === undefined) return full
      return `[[^${num}]](#fn-${fnId})`
    },
  )
}

export function InlineMarkdown({
  content,
  className,
  inline = false,
  footnoteNumbers,
}: InlineMarkdownProps) {
  if (!content) {
    return inline ? <span className={cn(INLINE_BASE_CLASS, className)} /> : null
  }

  const normalized = normalizeMarkdownEmphasis(
    escapeNonMathDollars(normalizeLatexDelimiters(content, { inline })),
  )
  const wrapperClassName = inline
    ? cn(INLINE_BASE_CLASS, className)
    : cn(BLOCK_BASE_CLASS, className)

  // Fast server-side path: zero unified/remark/rehype/katex overhead
  if (!NEEDS_FULL_MARKDOWN_RE.test(normalized)) {
    const rendered = renderSimpleInline(normalized, footnoteNumbers)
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
  const prepared = replaceKnownFootnoteRefs(normalized, footnoteNumbers)
  const fallback = inline ? (
    renderSimpleInline(normalized, footnoteNumbers)
  ) : (
    <p className="whitespace-pre-line">{normalized}</p>
  )

  return (
    <ClientRichMarkdown
      content={prepared}
      wrapperClassName={wrapperClassName}
      inline={inline}
      fallback={fallback}
    />
  )
}
