import type { ContentBlock } from '@/types/cms'

const FOOTNOTE_DEF_RE = /^\[\^([^\s\]]+)\]:\s*([\s\S]+)$/
const FOOTNOTE_REF_RE = /\[\^([^\s\]]+)\]/g

export interface ParsedFootnoteDef {
  id: string
  body: string
}

export function parseFootnoteDefinition(raw?: string | null): ParsedFootnoteDef | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('[^')) return null
  const match = trimmed.match(FOOTNOTE_DEF_RE)
  if (!match) return null
  const [, id, body] = match
  if (!id || !body?.trim()) return null
  return { id: id.trim(), body: body.trim() }
}

/**
 * Collects all footnote definitions across content blocks and assigns
 * 1-based display numbers in order of first reference (falling back to
 * definition order for unreferenced definitions).
 */
export function resolveFootnoteNumbers(blocks: ContentBlock[]): Record<string, number> {
  const definedIds = new Set<string>()
  const definitionOrder: string[] = []

  for (const block of blocks) {
    if (block.blockType !== 'biParagraph') continue
    const zhDef = parseFootnoteDefinition(block.zh)
    const enDef = parseFootnoteDefinition(block.en)
    const id = zhDef?.id ?? enDef?.id
    if (id && !definedIds.has(id)) {
      definedIds.add(id)
      definitionOrder.push(id)
    }
  }

  if (definedIds.size === 0) return {}

  const numbers: Record<string, number> = {}
  let nextNum = 1

  const scanRefs = (text?: string | null) => {
    if (!text || !text.includes('[^')) return
    for (const match of text.matchAll(FOOTNOTE_REF_RE)) {
      const id = match[1]
      if (id && definedIds.has(id) && !(id in numbers)) {
        numbers[id] = nextNum++
      }
    }
  }

  for (const block of blocks) {
    if (block.blockType === 'biParagraph') {
      if (parseFootnoteDefinition(block.zh) || parseFootnoteDefinition(block.en)) {
        continue
      }
      scanRefs(block.zh)
      scanRefs(block.en)
      scanRefs(block.translatorNote)
    } else if (block.blockType === 'callout') {
      scanRefs(block.zh)
      scanRefs(block.en)
    }
  }

  // Second pass: scan nested citations inside footnote definitions
  for (const block of blocks) {
    if (block.blockType !== 'biParagraph') continue
    const zhDef = parseFootnoteDefinition(block.zh)
    const enDef = parseFootnoteDefinition(block.en)
    if (zhDef) scanRefs(zhDef.body)
    if (enDef) scanRefs(enDef.body)
  }

  for (const id of definitionOrder) {
    if (!(id in numbers)) {
      numbers[id] = nextNum++
    }
  }

  return numbers
}
