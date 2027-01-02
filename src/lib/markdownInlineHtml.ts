type MdastNode = {
  type: string
  value?: string
  children?: MdastNode[]
  data?: {
    hName?: string
    hProperties?: Record<string, unknown>
  }
}

type AllowedInlineTag = 'sub' | 'sup'

const INLINE_FULL_TAG_RE = /^<(sub|sup)\b[^>]*>([\s\S]*?)<\/\1\s*>$/i
const INLINE_OPEN_TAG_RE = /^<(sub|sup)\b[^>]*>$/i
const INLINE_CLOSE_TAG_RE = /^<\/(sub|sup)\s*>$/i

function buildSafeInlineTagNode(tagName: AllowedInlineTag, children: MdastNode[]): MdastNode {
  return {
    type: 'libInlineHtml',
    data: {
      hName: tagName,
      hProperties: {},
    },
    children,
  }
}

function transformInlineHtmlNodes(node: MdastNode): void {
  if (!node.children || node.children.length === 0) return

  const nextChildren: MdastNode[] = []
  for (let i = 0; i < node.children.length; i += 1) {
    const child = node.children[i]!

    if (child.type === 'html' && typeof child.value === 'string') {
      const trimmed = child.value.trim()

      const fullMatch = trimmed.match(INLINE_FULL_TAG_RE)
      if (fullMatch) {
        const tagName = fullMatch[1]!.toLowerCase() as AllowedInlineTag
        const text = fullMatch[2] ?? ''
        nextChildren.push(
          buildSafeInlineTagNode(tagName, text ? [{ type: 'text', value: text }] : []),
        )
        continue
      }

      const openMatch = trimmed.match(INLINE_OPEN_TAG_RE)
      if (openMatch) {
        const tagName = openMatch[1]!.toLowerCase() as AllowedInlineTag
        let closeIdx = -1
        let depth = 1
        for (let j = i + 1; j < node.children.length; j += 1) {
          const sibling = node.children[j]!
          if (sibling.type === 'html' && typeof sibling.value === 'string') {
            const sibTrimmed = sibling.value.trim()
            const sibOpen = sibTrimmed.match(INLINE_OPEN_TAG_RE)
            if (sibOpen && sibOpen[1]!.toLowerCase() === tagName) {
              depth += 1
              continue
            }
            const sibClose = sibTrimmed.match(INLINE_CLOSE_TAG_RE)
            if (sibClose && sibClose[1]!.toLowerCase() === tagName) {
              depth -= 1
              if (depth === 0) {
                closeIdx = j
                break
              }
            }
          }
        }

        if (closeIdx !== -1) {
          const innerContainer: MdastNode = {
            type: 'root',
            children: node.children.slice(i + 1, closeIdx),
          }
          transformInlineHtmlNodes(innerContainer)
          nextChildren.push(buildSafeInlineTagNode(tagName, innerContainer.children ?? []))
          i = closeIdx
          continue
        }
      }
    }

    transformInlineHtmlNodes(child)
    nextChildren.push(child)
  }

  node.children = nextChildren
}

/**
 * Remark plugin that safely converts paired inline `<sub>...</sub>` and `<sup>...</sup>`
 * HTML nodes into native HAST elements with all attributes stripped, without enabling `rehype-raw`.
 */
export function remarkSafeInlineHtml() {
  return (tree: MdastNode) => {
    transformInlineHtmlNodes(tree)
  }
}
