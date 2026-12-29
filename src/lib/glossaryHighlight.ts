import type { ContentBlock, LibDomain, LibGlossary } from '@/types/cms'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export interface ReaderGlossaryTerm {
  id: string
  enTerm: string
  zhTerm: string
  domain: LibDomain
  shortDefinition?: string | null
  keepOriginal?: boolean | null
}

interface TermVariantSpec {
  pattern: string
  strictCase: boolean
  length: number
  term: ReaderGlossaryTerm
}

export interface CompiledGlossaryMatcher {
  scanRegex: RegExp
  resolveMatch: (matchedText: string) => ReaderGlossaryTerm | null
  termCount: number
}

/**
 * Short all-caps acronyms (2-4 letters, e.g. AI, IR, OS, API, GPU, BRDF)
 * must match case-sensitively so lowercase common English words are not matched.
 */
function isStrictCaseAcronym(value: string): boolean {
  return /^[A-Z]{2,4}$/.test(value)
}

/**
 * Expand a glossary enTerm into searchable variants:
 * - The full enTerm itself
 * - For parenthetical terms like "BRDF (Bidirectional Reflectance Distribution Function)",
 *   also extract both the outer and inner phrases so either form matches in prose.
 */
function extractTermVariants(enTerm: string): string[] {
  const trimmed = enTerm.trim()
  if (!trimmed) return []

  const results: string[] = [trimmed]
  const parenMatch = /^(.+?)\s*\(([^()]+)\)\s*$/.exec(trimmed)
  if (parenMatch) {
    const outer = parenMatch[1]?.trim() ?? ''
    const inner = parenMatch[2]?.trim() ?? ''
    if (outer.length >= 2 && /[a-z]/i.test(outer)) {
      results.push(outer)
    }
    if (inner.length >= 2 && /[a-z]/i.test(inner)) {
      results.push(inner)
    }
  }

  return results
}

/**
 * Build a boundary-aware regex pattern for a single term variant,
 * supporting simple English plurals (e.g. shaders, processes, entities, GPUs)
 * and avoiding partial matches inside hyphenated/underscored identifiers.
 */
function buildVariantPattern(variant: string, strictCase: boolean): string {
  const startsWithWord = /^[a-z0-9]/i.test(variant)
  const endsWithWord = /[a-z0-9]$/i.test(variant)
  const prefix = startsWithWord ? '(?<![a-z0-9_-])' : ''
  const suffix = endsWithWord ? '(?![a-z0-9_-])' : ''

  let body: string
  if (strictCase) {
    // Allow optional plural "s" after uppercase acronyms (e.g. GPUs, APIs)
    body = `${escapeRegExp(variant)}s?`
  } else if (variant.length >= 3 && /[a-z]$/.test(variant)) {
    if (/(?:s|x|z|ch|sh)$/.test(variant)) {
      body = `${escapeRegExp(variant)}(?:es)?`
    } else if (/[^aeiou]y$/.test(variant)) {
      body = `${escapeRegExp(variant.slice(0, -1))}(?:y|ies)`
    } else {
      body = `${escapeRegExp(variant)}s?`
    }
  } else {
    body = escapeRegExp(variant)
  }

  return `${prefix}${body}${suffix}`
}

/**
 * Strip markdown syntax that should not be matched (inline code, link URLs,
 * math formulas) and unwrap emphasis markers so server-side pre-filtering
 * closely reflects visible prose text.
 */
function stripNonProseMarkdown(text: string): string {
  return text
    .replace(/`[^`]*`/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]+\$/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, ' ')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '$1')
}

function buildVariantSpecs(terms: ReaderGlossaryTerm[]): TermVariantSpec[] {
  const seenVariants = new Set<string>()
  const specs: TermVariantSpec[] = []

  // Sort terms longest-first so longer terms own shared variants if any collide
  const sortedTerms = [...terms].sort((a, b) => b.enTerm.length - a.enTerm.length)

  for (const term of sortedTerms) {
    const variants = extractTermVariants(term.enTerm)
    for (const variant of variants) {
      if (variant.length < 2 || !/[a-z]/i.test(variant)) continue
      const strictCase = isStrictCaseAcronym(variant)
      const dedupKey = strictCase ? `S:${variant}` : `I:${variant.toLowerCase()}`
      if (seenVariants.has(dedupKey)) continue
      seenVariants.add(dedupKey)

      specs.push({
        pattern: buildVariantPattern(variant, strictCase),
        strictCase,
        length: variant.length,
        term,
      })
    }
  }

  specs.sort((a, b) => b.length - a.length)
  return specs
}

/**
 * Whether a glossary enTerm is a single plain English word (e.g. "uniform", "normal", "view")
 * rather than a multi-word phrase or uppercase acronym (e.g. "MCP", "GPU", "BRDF").
 * Single plain words are prone to polysemy across general prose, so in translated entries
 * we require the Chinese translation to actually mention the corresponding Chinese term.
 */
function isAmbiguousSingleWordTerm(enTerm: string): boolean {
  const trimmed = enTerm.trim()
  return /^[a-z]{3,}$/i.test(trimmed) && !isStrictCaseAcronym(trimmed)
}

function extractPrimaryChineseTerm(zhTerm: string): string {
  return zhTerm
    .replace(/\s*[（(][^（）()]+[）)]\s*/g, '')
    .trim()
}

/**
 * Server-side pre-filter: returns only the same-domain English glossary terms
 * that actually appear in this entry's English paragraph/callout blocks,
 * sorted longest-first for deterministic matching.
 */
export function filterEntryGlossaryTerms(
  terms: LibGlossary[],
  blocks: ContentBlock[],
): ReaderGlossaryTerm[] {
  if (!terms.length || !blocks.length) return []

  const englishChunks: string[] = []
  const chineseChunks: string[] = []
  for (const block of blocks) {
    if (block.blockType === 'biParagraph' || block.blockType === 'callout') {
      if (block.en && block.en.trim()) {
        englishChunks.push(stripNonProseMarkdown(block.en))
      }
      if (block.zh && block.zh.trim() && /[\u4e00-\u9fff]/.test(block.zh)) {
        chineseChunks.push(block.zh)
      }
    }
  }
  if (englishChunks.length === 0) return []

  const combinedEnglish = englishChunks.join('\n')
  const combinedChinese = chineseChunks.join('\n')
  const hasChineseTranslation = combinedChinese.length > 0

  const deduped = new Map<string, ReaderGlossaryTerm>()
  for (const term of terms) {
    const en = term.enTerm?.trim()
    if (!en || en.length < 2 || !/[a-z]/i.test(en)) continue
    const key = en.toLowerCase()
    if (!deduped.has(key)) {
      deduped.set(key, {
        id: String(term.id),
        enTerm: en,
        zhTerm: term.zhTerm.trim(),
        domain: term.domain,
        shortDefinition: term.shortDefinition ?? null,
        keepOriginal: term.keepOriginal ?? null,
      })
    }
  }

  const candidates = Array.from(deduped.values()).sort(
    (a, b) => b.enTerm.length - a.enTerm.length,
  )

  const matched: ReaderGlossaryTerm[] = []
  for (const candidate of candidates) {
    const variants = extractTermVariants(candidate.enTerm)
    const hit = variants.some((variant) => {
      if (variant.length < 2 || !/[a-z]/i.test(variant)) return false
      const strictCase = isStrictCaseAcronym(variant)
      const pattern = buildVariantPattern(variant, strictCase)
      const regex = new RegExp(pattern, strictCase ? '' : 'i')
      return regex.test(combinedEnglish)
    })
    if (!hit) continue

    if (
      hasChineseTranslation &&
      !candidate.keepOriginal &&
      isAmbiguousSingleWordTerm(candidate.enTerm)
    ) {
      const primaryZh = extractPrimaryChineseTerm(candidate.zhTerm)
      if (
        primaryZh &&
        /[\u4e00-\u9fff]/.test(primaryZh) &&
        !combinedChinese.includes(primaryZh)
      ) {
        continue
      }
    }

    matched.push(candidate)
  }

  return matched
}

/**
 * Compile a single longest-first global scan regex + exact variant resolver
 * (preserving strict case for short uppercase acronyms) for client-side scanning.
 */
export function compileGlossaryMatcher(
  terms: ReaderGlossaryTerm[],
): CompiledGlossaryMatcher | null {
  if (!terms.length) return null

  const specs = buildVariantSpecs(terms)
  if (specs.length === 0) return null

  const scanRegex = new RegExp(
    specs.map((s) => s.pattern).join('|'),
    'gi',
  )

  const anchoredChecks = specs.map((spec) => ({
    regex: new RegExp(`^(?:${spec.pattern})$`, spec.strictCase ? '' : 'i'),
    term: spec.term,
  }))

  const resolveMatch = (matchedText: string): ReaderGlossaryTerm | null => {
    for (let i = 0; i < anchoredChecks.length; i++) {
      const check = anchoredChecks[i]!
      if (check.regex.test(matchedText)) {
        return check.term
      }
    }
    return null
  }

  return {
    scanRegex,
    resolveMatch,
    termCount: terms.length,
  }
}
