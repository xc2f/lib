import { NextResponse, type NextRequest } from 'next/server'

import { getAllSeries, getGlossaryTerms, getPublishedEntries } from '@/lib/cms'
import type { LibDomain, LibEntry, LibGlossary, LibSeries } from '@/types/cms'

export interface SearchResultItem {
  id: string
  kind: 'article' | 'chapter' | 'series' | 'glossary'
  title: string
  subtitle?: string
  domain: LibDomain
  href: string
  snippet?: string
  badge?: string
}

const STOP_SUFFIXES = [
  '基础知识',
  '基本概念',
  '基本原理',
  '相关知识',
  '相关概念',
  '基础语法',
  '基础',
  '基本',
  '入门',
  '概念',
  '原理',
  '知识',
  '简介',
  '概览',
  '了解',
  '熟悉',
  '掌握',
  '相关',
]

function extractSearchTokens(raw: string): { full: string; tokens: string[] } {
  const full = raw.trim().toLowerCase()
  if (!full) return { full: '', tokens: [] }

  const tokenSet = new Set<string>()

  // Split by whitespace, punctuation, and common Chinese conjunctions
  const roughParts = full
    .split(/[\s、，,。；;：:（）()【】[\]/|·—]+|[与和及](?=[\u4e00-\u9fffA-Za-z0-9])/)
    .map((p) => p.trim())
    .filter(Boolean)

  for (const part of roughParts) {
    // Also split Latin/tech segments from adjacent Chinese characters (e.g. "Python基础" -> "python", "基础")
    const subParts = part
      .split(/(?<=[\u4e00-\u9fff])(?=[a-z0-9])|(?<=[a-z0-9+#.])(?=[\u4e00-\u9fff])/)
      .map((s) => s.trim())
      .filter(Boolean)

    const candidates = subParts.length > 1 ? [part, ...subParts] : [part]

    for (const cand of candidates) {
      if (cand.length >= 2 || cand === 'c') {
        tokenSet.add(cand)
      }

      // Strip common Chinese filler prefixes/suffixes (e.g. "线性代数基础" -> "线性代数")
      for (const filler of STOP_SUFFIXES) {
        if (cand.length > filler.length + 1 && cand.endsWith(filler)) {
          const stripped = cand.slice(0, -filler.length).trim()
          if (stripped.length >= 2) tokenSet.add(stripped)
        }
        if (cand.length > filler.length + 1 && cand.startsWith(filler)) {
          const stripped = cand.slice(filler.length).trim()
          if (stripped.length >= 2) tokenSet.add(stripped)
        }
      }
    }
  }

  // Remove standalone filler words if we have more specific tokens
  const allTokens = Array.from(tokenSet)
  const nonFiller = allTokens.filter((t) => !STOP_SUFFIXES.includes(t))
  const finalTokens = nonFiller.length > 0 ? nonFiller : allTokens.length > 0 ? allTokens : [full]

  return { full, tokens: finalTokens }
}

function resolveSeriesSlug(series: LibEntry['series']): string | null {
  if (!series || typeof series !== 'object') return null
  return (series as LibSeries).slug ?? null
}

function includesAny(text: string | null | undefined, terms: string[]): string | null {
  if (!text) return null
  const lower = text.toLowerCase()
  for (const term of terms) {
    if (lower.includes(term)) return term
  }
  return null
}

function extractEntrySnippet(
  entry: LibEntry,
  full: string,
  tokens: string[],
): string | undefined {
  const needles = [full, ...tokens]
  if (includesAny(entry.aiSummary?.tldr, needles)) {
    return entry.aiSummary?.tldr ?? undefined
  }

  for (const block of entry.contentBlocks ?? []) {
    if (block.blockType === 'biParagraph' || block.blockType === 'callout') {
      if (includesAny(block.zh, needles)) return block.zh.slice(0, 140)
      if (includesAny(block.en, needles)) return block.en?.slice(0, 140)
    }
    if (block.blockType === 'biHeading') {
      if (includesAny(block.zh, needles) || includesAny(block.en, needles)) {
        return `${block.zh}${block.en ? ` · ${block.en}` : ''}`
      }
    }
  }

  return entry.aiSummary?.tldr?.slice(0, 140) || undefined
}

function scoreEntry(entry: LibEntry, full: string, tokens: string[]): number {
  let score = 0
  const title = entry.title.toLowerCase()
  const originalTitle = entry.sourceMeta?.originalTitle?.toLowerCase() ?? ''
  const author = entry.sourceMeta?.author?.toLowerCase() ?? ''
  const tldr = entry.aiSummary?.tldr?.toLowerCase() ?? ''
  const tags = (entry.tags ?? []).map((t) => t.toLowerCase())

  const headings: string[] = []
  const bodies: string[] = []
  for (const block of entry.contentBlocks ?? []) {
    if (block.blockType === 'biHeading') {
      if (block.zh) headings.push(block.zh.toLowerCase())
      if (block.en) headings.push(block.en.toLowerCase())
    } else if (block.blockType === 'biParagraph' || block.blockType === 'callout') {
      if (block.zh) bodies.push(block.zh.toLowerCase())
      if (block.en) bodies.push(block.en.toLowerCase())
    }
  }

  // Full query match (highest signal)
  if (title.includes(full)) score += 100
  if (originalTitle.includes(full)) score += 80
  if (tags.some((t) => t.includes(full))) score += 70
  if (tldr.includes(full)) score += 45
  if (author.includes(full)) score += 45
  if (headings.some((h) => h.includes(full))) score += 40
  else if (bodies.some((b) => b.includes(full))) score += 25

  // Per-token scoring
  let matchedTokenCount = 0
  for (const token of tokens) {
    let tokenScore = 0
    if (title.includes(token)) tokenScore += 32
    if (originalTitle.includes(token)) tokenScore += 26
    if (tags.some((t) => t === token)) tokenScore += 30
    else if (tags.some((t) => t.includes(token))) tokenScore += 20
    if (tldr.includes(token)) tokenScore += 14
    if (headings.some((h) => h.includes(token))) tokenScore += 14
    else if (bodies.some((b) => b.includes(token))) tokenScore += 8

    if (tokenScore > 0) {
      matchedTokenCount += 1
      score += tokenScore
    }
  }

  if (tokens.length > 1 && matchedTokenCount === tokens.length) {
    score += 25
  }

  return score
}

function scoreSeries(series: LibSeries, full: string, tokens: string[]): number {
  let score = 0
  const title = series.title.toLowerCase()
  const desc = series.description?.toLowerCase() ?? ''
  const slug = series.slug.toLowerCase()

  if (title.includes(full)) score += 95
  if (slug.includes(full)) score += 60
  if (desc.includes(full)) score += 40

  let matchedTokenCount = 0
  for (const token of tokens) {
    let tokenScore = 0
    if (title.includes(token)) tokenScore += 30
    if (slug.includes(token)) tokenScore += 18
    if (desc.includes(token)) tokenScore += 12

    if (tokenScore > 0) {
      matchedTokenCount += 1
      score += tokenScore
    }
  }

  if (tokens.length > 1 && matchedTokenCount === tokens.length) {
    score += 25
  }

  return score
}

function scoreGlossary(term: LibGlossary, full: string, tokens: string[]): number {
  let score = 0
  const en = term.enTerm.toLowerCase()
  const zh = term.zhTerm.toLowerCase()
  const def = term.shortDefinition?.toLowerCase() ?? ''

  if (en === full || zh === full) score += 130
  else if (en.includes(full) || zh.includes(full)) score += 85
  if (def.includes(full)) score += 35

  let matchedTokenCount = 0
  for (const token of tokens) {
    let tokenScore = 0
    if (en === token || zh === token) tokenScore += 50
    else if (en.includes(token) || zh.includes(token)) tokenScore += 30
    if (def.includes(token)) tokenScore += 12

    if (tokenScore > 0) {
      matchedTokenCount += 1
      score += tokenScore
    }
  }

  if (tokens.length > 1 && matchedTokenCount === tokens.length) {
    score += 25
  }

  return score
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q')?.trim() ?? ''

  const [entries, seriesList, glossary] = await Promise.all([
    getPublishedEntries(200),
    getAllSeries({ limit: 100 }),
    getGlossaryTerms({ limit: 500 }),
  ])

  const { full, tokens } = extractSearchTokens(q)

  if (!full) {
    // Return quick suggestions when search input is empty
    const results: SearchResultItem[] = [
      ...seriesList.slice(0, 3).map((s) => ({
        id: `series-${s.id}`,
        kind: 'series' as const,
        title: s.title,
        subtitle: s.description?.slice(0, 80) || undefined,
        domain: s.domain,
        href: `/series/${s.slug}`,
        badge: s.seriesType === 'tutorial' ? '教程' : '合集',
      })),
      ...entries.slice(0, 5).map((e) => {
        const sSlug = resolveSeriesSlug(e.series)
        const href =
          e.entryType === 'tutorial' && sSlug
            ? `/series/${sSlug}/${e.slug}`
            : `/articles/${e.slug}`
        return {
          id: `entry-${e.id}`,
          kind: e.entryType === 'tutorial' ? ('chapter' as const) : ('article' as const),
          title: e.title,
          subtitle: e.sourceMeta?.originalTitle || undefined,
          domain: e.domain,
          href,
          badge: e.readingTime ? `${e.readingTime} min` : undefined,
        }
      }),
    ]
    return NextResponse.json({ results })
  }

  const scored: Array<{ score: number; item: SearchResultItem }> = []

  for (const s of seriesList) {
    const score = scoreSeries(s, full, tokens)
    if (score > 0) {
      scored.push({
        score,
        item: {
          id: `series-${s.id}`,
          kind: 'series',
          title: s.title,
          subtitle: s.description?.slice(0, 100) || undefined,
          domain: s.domain,
          href: `/series/${s.slug}`,
          badge: s.seriesType === 'tutorial' ? '教程' : '合集',
        },
      })
    }
  }

  for (const e of entries) {
    const score = scoreEntry(e, full, tokens)
    if (score > 0) {
      const sSlug = resolveSeriesSlug(e.series)
      const href =
        e.entryType === 'tutorial' && sSlug
          ? `/series/${sSlug}/${e.slug}`
          : `/articles/${e.slug}`
      scored.push({
        score,
        item: {
          id: `entry-${e.id}`,
          kind: e.entryType === 'tutorial' ? 'chapter' : 'article',
          title: e.title,
          subtitle: e.sourceMeta?.originalTitle || undefined,
          domain: e.domain,
          href,
          snippet: extractEntrySnippet(e, full, tokens),
          badge: e.readingTime ? `${e.readingTime} min` : undefined,
        },
      })
    }
  }

  for (const g of glossary) {
    const score = scoreGlossary(g, full, tokens)
    if (score > 0) {
      scored.push({
        score,
        item: {
          id: `glossary-${g.id}`,
          kind: 'glossary',
          title: `${g.enTerm} → ${g.zhTerm}`,
          subtitle: g.shortDefinition || undefined,
          domain: g.domain,
          href: `/glossary?domain=${g.domain}&q=${encodeURIComponent(g.enTerm)}`,
          badge: g.keepOriginal ? '保留英文' : '术语',
        },
      })
    }
  }

  scored.sort((a, b) => b.score - a.score)

  return NextResponse.json({
    results: scored.slice(0, 18).map((s) => s.item),
  })
}
