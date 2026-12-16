import {
  BiRendererClient,
  type PreparedFigureMeta,
} from '@/components/reader/BiRendererClient'
import { getPublishedSourceLinkMap, resolveMediaUrl } from '@/lib/cms'
import { resolveFootnoteNumbers } from '@/lib/footnotes'
import {
  blocksHaveExternalMarkdownLinks,
  rewriteBlocksInternalLinks,
} from '@/lib/internalLinks'
import { resolveHeadingAnchors } from '@/lib/utils'
import type { ContentBlock, MediaDoc } from '@/types/cms'

interface BiRendererProps {
  blocks?: ContentBlock[] | null
}

export async function BiRenderer({ blocks }: BiRendererProps) {
  if (!blocks || blocks.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        本文尚未录入正文内容区块。
      </div>
    )
  }

  const linkMap = blocksHaveExternalMarkdownLinks(blocks)
    ? await getPublishedSourceLinkMap()
    : null
  const resolvedBlocks =
    linkMap && linkMap.size > 0 ? rewriteBlocksInternalLinks(blocks, linkMap) : blocks

  const anchorMap = resolveHeadingAnchors(resolvedBlocks)
  const anchors: Record<number, string> = {}
  for (const [idx, id] of anchorMap.entries()) {
    anchors[idx] = id
  }
  const footnoteNumbers = resolveFootnoteNumbers(resolvedBlocks)

  const figures: Record<number, PreparedFigureMeta> = {}
  const sanitizedBlocks: ContentBlock[] = resolvedBlocks.map((block, index) => {
    if (block.blockType !== 'figureBlock') return block

    const src = resolveMediaUrl(block.image, 'large')
    if (src) {
      const mediaObj =
        block.image && typeof block.image === 'object'
          ? (block.image as MediaDoc)
          : null
      figures[index] = {
        src,
        alt: block.alt || mediaObj?.alt || block.caption || '技术插图',
        width: mediaObj?.width,
        height: mediaObj?.height,
      }
    }

    // Strip nested MediaDoc sizes payload before passing to client
    return {
      ...block,
      image: null,
    }
  })

  return (
    <BiRendererClient
      blocks={sanitizedBlocks}
      anchors={anchors}
      figures={figures}
      footnoteNumbers={footnoteNumbers}
    />
  )
}
