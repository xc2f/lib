import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkCjkFriendly from 'remark-cjk-friendly'
import remarkCjkFriendlyGfmStrikethrough from 'remark-cjk-friendly-gfm-strikethrough'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'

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

const REMARK_PLUGINS = [
  remarkGfm,
  remarkCjkFriendly,
  remarkCjkFriendlyGfmStrikethrough,
  remarkMath,
]

export function InlineMarkdown({ content, className, inline = false }: InlineMarkdownProps) {
  const normalized = normalizeMarkdownEmphasis(content)

  if (inline) {
    return (
      <span className={cn('[&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.88em] [&_code]:font-medium', className)}>
        <ReactMarkdown
          remarkPlugins={REMARK_PLUGINS}
          rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
          components={{
            p: ({ children }) => <>{children}</>,
            a: ({ href, children, ...props }) => {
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
            },
          }}
        >
          {normalized}
        </ReactMarkdown>
      </span>
    )
  }

  return (
    <div
      className={cn(
        'bi-prose prose prose-zinc dark:prose-invert max-w-none',
        'prose-p:leading-[1.85] prose-p:my-2',
        'prose-strong:font-semibold prose-strong:text-foreground',
        'prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5',
        'prose-blockquote:border-l-2 prose-blockquote:border-border prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-muted-foreground',
        'prose-table:text-sm prose-th:border prose-th:border-border prose-th:bg-muted/50 prose-th:px-3 prose-th:py-1.5 prose-td:border prose-td:border-border prose-td:px-3 prose-td:py-1.5',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
        components={{
          a: ({ href, children, ...props }) => {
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
          },
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  )
}
