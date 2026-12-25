import {
  BiRendererClient,
  type PreparedFigureMeta,
} from '@/components/reader/BiRendererClient'
import {
  getGlossaryTerms,
  getPublishedSourceLinkMap,
  resolveMediaUrl,
} from '@/lib/cms'
import { resolveFootnoteNumbers } from '@/lib/footnotes'
import { filterEntryGlossaryTerms } from '@/lib/glossaryHighlight'
import {
  blocksHaveExternalMarkdownLinks,
  rewriteBlocksInternalLinks,
} from '@/lib/internalLinks'
import { resolveHeadingAnchors } from '@/lib/utils'
import type { ContentBlock, LibDomain, LibGlossary, MediaDoc } from '@/types/cms'

interface BiRendererProps {
  blocks?: ContentBlock[] | null
  domain?: LibDomain
  linkMap?: Map<string, string> | null
  domainGlossary?: LibGlossary[]
}

export async function BiRenderer({
  blocks,
  domain,
  linkMap: prefetchedLinkMap,
  domainGlossary: prefetchedGlossary,
}: BiRendererProps) {
  if (!blocks || blocks.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        本文暂无正文内容。
      </div>
    )
  }

  const [linkMap, domainGlossary] = await Promise.all([
    prefetchedLinkMap !== undefined
      ? Promise.resolve(prefetchedLinkMap)
      : blocksHaveExternalMarkdownLinks(blocks)
        ? getPublishedSourceLinkMap()
        : Promise.resolve(null),
    prefetchedGlossary !== undefined
      ? Promise.resolve(prefetchedGlossary)
      : domain
        ? getGlossaryTerms({ domain })
        : Promise.resolve([]),
  ])
  const resolvedBlocks =
    linkMap && linkMap.size > 0 ? rewriteBlocksInternalLinks(blocks, linkMap) : blocks
  const glossaryTerms = filterEntryGlossaryTerms(domainGlossary, resolvedBlocks)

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
      glossaryTerms={glossaryTerms}
    />
  )
}
