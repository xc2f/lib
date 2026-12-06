import { BiCalloutView } from '@/components/reader/BiCalloutView'
import { BiHeadingView } from '@/components/reader/BiHeadingView'
import { BiParagraphView } from '@/components/reader/BiParagraphView'
import { CodeBlockView } from '@/components/reader/CodeBlockView'
import { FigureBlockView } from '@/components/reader/FigureBlockView'
import { InlineMarkdown } from '@/components/reader/InlineMarkdown'
import { MathBlockView } from '@/components/reader/MathBlockView'
import { resolveMediaUrl } from '@/lib/cms'
import { resolveHeadingAnchors } from '@/lib/utils'
import type { ContentBlock, MediaDoc } from '@/types/cms'

interface BiRendererProps {
  blocks?: ContentBlock[] | null
}

export function BiRenderer({ blocks }: BiRendererProps) {
  if (!blocks || blocks.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        本文尚未录入正文内容区块。
      </div>
    )
  }

  const anchors = resolveHeadingAnchors(blocks)

  return (
    <div className="bi-article-content">
      {blocks.map((block, index) => {
        const key = block.id ?? `${block.blockType}-${index}`

        switch (block.blockType) {
          case 'biParagraph': {
            const hasEn = Boolean(block.en && block.en.trim())
            const hasNote = Boolean(block.translatorNote && block.translatorNote.trim())
            return (
              <BiParagraphView
                key={key}
                hasEn={hasEn}
                zhNode={<InlineMarkdown content={block.zh} />}
                enNode={
                  hasEn ? (
                    <InlineMarkdown
                      content={block.en!}
                      className="prose-p:leading-[1.7] prose-p:my-1 text-zinc-500 dark:text-zinc-400"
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
            const anchor = anchors.get(index) ?? `section-${index + 1}`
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
                      className="prose-p:my-1 text-[13.5px] text-zinc-500 dark:text-zinc-400"
                    />
                  ) : undefined
                }
              />
            )
          }

          case 'figureBlock': {
            const src = resolveMediaUrl(block.image, 'large')
            if (!src) return null
            const mediaObj =
              block.image && typeof block.image === 'object'
                ? (block.image as MediaDoc)
                : null
            return (
              <FigureBlockView
                key={key}
                src={src}
                alt={block.alt || mediaObj?.alt || block.caption || '技术插图'}
                caption={block.caption}
                width={mediaObj?.width}
                height={mediaObj?.height}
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
