import {
  getAllSeries,
  getArticles,
  getEntryBySlug,
  getGlossaryTerms,
  getPaginatedArticles,
  getPaginatedSeries,
  getSeriesBySlug,
  getSeriesChapterCounts,
  getSeriesChapters,
  resolveMediaUrl,
} from '@/lib/cms'
import {
  DIFFICULTY_META,
  DOMAIN_LIST,
  DOMAIN_MAP,
  getDomainMeta,
  isValidDomain,
  SERIES_STATUS_LABELS,
  SERIES_TYPE_LABELS,
} from '@/lib/domains'
import { extractStandaloneCodeFromCallout } from '@/lib/markdown'
import { isMarkdownExportDisabled } from '@/lib/markdownExport'
import { flattenGroupedChapters, groupChaptersBySection } from '@/lib/utils'
import type {
  CalloutVariant,
  ContentBlock,
  DifficultyLevel,
  LibDomain,
  LibEntry,
  LibGlossary,
  LibSeries,
  PrerequisiteItem,
  SeriesType,
} from '@/types/cms'

export interface RenderedMarkdownPage {
  status: number
  markdown: string
}

export type MarkdownBilingualMode = 'zh' | 'en' | 'zh-en' | 'en-zh'

function parseMarkdownMode(searchParams: URLSearchParams): MarkdownBilingualMode {
  const raw = searchParams.get('mode')
  if (raw === 'en' || raw === 'zh-en' || raw === 'en-zh') {
    return raw
  }
  return 'zh'
}

const SITE_NAME = 'Lib 文库'
const SITE_DESCRIPTION =
  '计算机、人工智能、图形学、数学与物理的双语技术文库。'

const CALLOUT_LABELS: Record<CalloutVariant, string> = {
  note: '提示',
  warning: '注意',
  translator: '译者按',
}

function escapeYaml(value: string): string {
  return JSON.stringify(value.replace(/\s+/g, ' ').trim())
}

function buildFrontmatter(
  fields: Record<string, string | number | string[] | null | undefined>,
): string {
  const lines = ['---']
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      if (value.length === 0) continue
      lines.push(`${key}: [${value.map((v) => escapeYaml(v)).join(', ')}]`)
    } else if (typeof value === 'number') {
      lines.push(`${key}: ${value}`)
    } else {
      lines.push(`${key}: ${escapeYaml(value)}`)
    }
  }
  lines.push('---')
  return lines.join('\n')
}

function resolvePrerequisiteHref(
  item: PrerequisiteItem,
  siteUrl: string,
): string | null {
  if (item.linkType === 'none') return null
  if (item.linkType === 'custom') {
    const raw = (item.url || '').trim()
    if (!raw) return null
    return /^https?:\/\//i.test(raw)
      ? raw
      : `${siteUrl}${raw.startsWith('/') ? '' : '/'}${raw}`
  }

  if (item.linkType === 'reference' && item.reference) {
    const { relationTo, value } = item.reference
    if (!value || typeof value !== 'object') return null

    if (relationTo === 'lib-series' && value.slug) {
      return `${siteUrl}/series/${value.slug}`
    }
    if (relationTo === 'lib-entries' && value.slug) {
      if (
        value.entryType === 'tutorial' &&
        value.series &&
        typeof value.series === 'object' &&
        value.series.slug
      ) {
        return `${siteUrl}/series/${value.series.slug}/${value.slug}`
      }
      return `${siteUrl}/articles/${value.slug}`
    }
    if (relationTo === 'lib-glossary') {
      const term = value.enTerm || value.zhTerm
      return term
        ? `${siteUrl}/glossary?q=${encodeURIComponent(term)}`
        : `${siteUrl}/glossary`
    }
  }

  return null
}

function renderPrerequisites(
  items: PrerequisiteItem[] | null | undefined,
  siteUrl: string,
): string | null {
  if (!items || items.length === 0) return null
  const lines = items.map((item) => {
    const href = resolvePrerequisiteHref(item, siteUrl)
    return href ? `- [${item.text}](${href})` : `- ${item.text}`
  })
  return `### 前置知识\n\n${lines.join('\n')}`
}

function renderCodeFence(code: string, language?: string): string {
  const matches = code.match(/`+/g)
  const maxRun = matches ? Math.max(...matches.map((m) => m.length)) : 0
  const fence = '`'.repeat(Math.max(3, maxRun + 1))
  const lang = (language || '').trim()
  return `${fence}${lang}\n${code.replace(/\n$/, '')}\n${fence}`
}

function renderBlockquote(text: string): string {
  return text
    .trim()
    .split('\n')
    .map((line) => (line.trim() ? `> ${line}` : '>'))
    .join('\n')
}

function renderContentBlocks(
  blocks: ContentBlock[] | null | undefined,
  mode: MarkdownBilingualMode = 'zh',
): string {
  if (!blocks || blocks.length === 0) return ''

  const parts: string[] = []
  for (const block of blocks) {
    switch (block.blockType) {
      case 'biHeading': {
        const hashes =
          block.level === 'h4' ? '####' : block.level === 'h3' ? '###' : '##'
        const zh = block.zh?.trim() || ''
        const en = block.en?.trim() || ''
        if (mode === 'en') {
          const title = en || zh
          if (title) parts.push(`${hashes} ${title}`)
        } else if (mode === 'zh-en') {
          const primary = zh || en
          if (primary) {
            parts.push(
              zh && en && zh !== en
                ? `${hashes} ${zh}\n\n*${en}*`
                : `${hashes} ${primary}`,
            )
          }
        } else if (mode === 'en-zh') {
          const primary = en || zh
          if (primary) {
            parts.push(
              zh && en && zh !== en
                ? `${hashes} ${en}\n\n*${zh}*`
                : `${hashes} ${primary}`,
            )
          }
        } else {
          const title = zh || en
          if (title) parts.push(`${hashes} ${title}`)
        }
        break
      }
      case 'biParagraph': {
        const zh = block.zh?.trim() || ''
        const en = block.en?.trim() || ''
        if (mode === 'en') {
          const text = en || zh
          if (text) parts.push(text)
        } else if (mode === 'zh-en') {
          if (zh) parts.push(zh)
          if (en && en !== zh) parts.push(en)
        } else if (mode === 'en-zh') {
          if (en) parts.push(en)
          if (zh && zh !== en) parts.push(zh)
        } else {
          const text = zh || en
          if (text) parts.push(text)
        }
        if (block.translatorNote?.trim()) {
          parts.push(renderBlockquote(`**译者按**：${block.translatorNote.trim()}`))
        }
        break
      }
      case 'codeBlock': {
        const segments: string[] = []
        if (block.filename?.trim()) {
          segments.push(`\`${block.filename.trim()}\``)
        }
        segments.push(renderCodeFence(block.code || '', block.language))
        if (block.caption?.trim()) {
          segments.push(`*${block.caption.trim()}*`)
        }
        parts.push(segments.join('\n\n'))
        break
      }
      case 'mathBlock': {
        const segments = [`$$\n${(block.latex || '').trim()}\n$$`]
        if (block.caption?.trim()) {
          segments.push(`*${block.caption.trim()}*`)
        }
        parts.push(segments.join('\n\n'))
        break
      }
      case 'callout': {
        const standaloneCode = extractStandaloneCodeFromCallout(
          block.variant,
          block.zh,
          block.en,
          mode === 'en' || mode === 'en-zh',
        )
        if (standaloneCode) {
          const fence = `\`\`\`${standaloneCode.language}\n${standaloneCode.code}\n\`\`\``
          parts.push(
            standaloneCode.caption ? `${fence}\n\n*${standaloneCode.caption}*` : fence,
          )
          break
        }
        const label = CALLOUT_LABELS[block.variant] ?? '提示'
        const zh = block.zh?.trim() || ''
        const en = block.en?.trim() || ''
        let content = ''
        if (mode === 'en') {
          content = en || zh
        } else if (mode === 'zh-en') {
          content = [zh, en && en !== zh ? en : ''].filter(Boolean).join('\n\n')
        } else if (mode === 'en-zh') {
          content = [en, zh && zh !== en ? zh : ''].filter(Boolean).join('\n\n')
        } else {
          content = zh || en
        }
        if (content) {
          parts.push(renderBlockquote(`**${label}**\n\n${content}`))
        }
        break
      }
      case 'figureBlock': {
        const imageUrl = resolveMediaUrl(block.image)
        const alt =
          block.alt?.trim() ||
          block.caption?.trim() ||
          (block.image && typeof block.image === 'object' ? block.image.alt?.trim() : '') ||
          'figure'
        if (imageUrl) {
          const segments = [`![${alt}](${imageUrl})`]
          if (block.caption?.trim()) {
            segments.push(`*${block.caption.trim()}*`)
          }
          parts.push(segments.join('\n\n'))
        } else if (block.caption?.trim()) {
          parts.push(`*${block.caption.trim()}*`)
        }
        break
      }
    }
  }

  return parts.join('\n\n')
}

function renderEntryMarkdown(
  entry: LibEntry,
  canonicalUrl: string,
  siteUrl: string,
  extra?: {
    series?: LibSeries
    prevChapter?: LibEntry | null
    nextChapter?: LibEntry | null
    mode?: MarkdownBilingualMode
  },
): string {
  const domain = getDomainMeta(entry.domain)
  const difficulty = entry.difficulty ? DIFFICULTY_META[entry.difficulty]?.label : undefined
  const frontmatter = buildFrontmatter({
    title: entry.title,
    url: canonicalUrl,
    type: entry.entryType,
    domain: domain.label,
    series: extra?.series?.title,
    chapterOrder: entry.chapterOrder ?? undefined,
    difficulty,
    readingTime: entry.readingTime ? `${entry.readingTime} min` : undefined,
    publishedAt: entry.publishedAt ?? undefined,
    originalTitle: entry.sourceMeta?.originalTitle ?? undefined,
    author: entry.sourceMeta?.author ?? undefined,
    sourceUrl: entry.sourceMeta?.sourceUrl ?? undefined,
    license: entry.sourceMeta?.license ?? undefined,
    tags: entry.tags ?? undefined,
  })

  const sections: string[] = [frontmatter, `# ${entry.title}`]

  const metaLines: string[] = []
  metaLines.push(`- 学科：[${domain.label}](${siteUrl}/topics/${domain.value})`)
  if (extra?.series) {
    metaLines.push(
      `- 所属专题：[${extra.series.title}](${siteUrl}/series/${extra.series.slug})`,
    )
  }
  if (difficulty) metaLines.push(`- 难度：${difficulty}`)
  if (entry.readingTime) metaLines.push(`- 预计阅读：${entry.readingTime} 分钟`)
  if (entry.sourceMeta?.originalTitle) {
    metaLines.push(`- 原文标题：${entry.sourceMeta.originalTitle}`)
  }
  if (entry.sourceMeta?.author) {
    metaLines.push(`- 原作者：${entry.sourceMeta.author}`)
  }
  if (entry.sourceMeta?.sourceUrl) {
    metaLines.push(`- 原文链接：${entry.sourceMeta.sourceUrl}`)
  }
  if (entry.sourceMeta?.license) {
    metaLines.push(`- 许可协议：${entry.sourceMeta.license}`)
  }
  sections.push(metaLines.join('\n'))

  const ai = entry.aiSummary
  if (ai && (ai.tldr || ai.keyTakeaways?.length || ai.prerequisites?.length)) {
    const aiParts: string[] = ['## AI Brief']
    if (ai.tldr?.trim()) {
      aiParts.push(ai.tldr.trim())
    }
    const prereqMd = renderPrerequisites(ai.prerequisites, siteUrl)
    if (prereqMd) aiParts.push(prereqMd)
    if (ai.keyTakeaways && ai.keyTakeaways.length > 0) {
      const items = ai.keyTakeaways.map(
        (item) => `- **${item.heading}**：${item.detail}`,
      )
      aiParts.push(`### 核心要点\n\n${items.join('\n')}`)
    }
    sections.push(aiParts.join('\n\n'))
  }

  const body = renderContentBlocks(entry.contentBlocks, extra?.mode ?? 'zh')
  if (body) {
    sections.push(body)
  }

  if (extra?.series && (extra.prevChapter || extra.nextChapter)) {
    const navLines: string[] = []
    if (extra.prevChapter) {
      navLines.push(
        `- 上一章：[${extra.prevChapter.title}](${siteUrl}/series/${extra.series.slug}/${extra.prevChapter.slug})`,
      )
    }
    if (extra.nextChapter) {
      navLines.push(
        `- 下一章：[${extra.nextChapter.title}](${siteUrl}/series/${extra.series.slug}/${extra.nextChapter.slug})`,
      )
    }
    sections.push(`## 章节导航\n\n${navLines.join('\n')}`)
  }

  return sections.join('\n\n') + '\n'
}

export function renderRestrictedEntryMarkdown(
  entry: LibEntry,
  canonicalUrl: string,
  siteUrl: string,
  series?: LibSeries,
): string {
  const domain = getDomainMeta(entry.domain)
  const frontmatter = buildFrontmatter({
    title: entry.title,
    url: canonicalUrl,
    type: entry.entryType,
    domain: domain.label,
    series: series?.title,
    originalTitle: entry.sourceMeta?.originalTitle ?? undefined,
    author: entry.sourceMeta?.author ?? undefined,
    sourceUrl: entry.sourceMeta?.sourceUrl ?? undefined,
    license: entry.sourceMeta?.license ?? undefined,
    markdownExport: 'disabled',
  })

  const metaLines: string[] = [
    `- 学科：[${domain.label}](${siteUrl}/topics/${domain.value})`,
  ]
  if (series) {
    metaLines.push(`- 所属专题：[${series.title}](${siteUrl}/series/${series.slug})`)
  }
  if (entry.sourceMeta?.originalTitle) {
    metaLines.push(`- 原文标题：${entry.sourceMeta.originalTitle}`)
  }
  if (entry.sourceMeta?.author) {
    metaLines.push(`- 原作者：${entry.sourceMeta.author}`)
  }
  if (entry.sourceMeta?.sourceUrl) {
    metaLines.push(`- 原文链接：${entry.sourceMeta.sourceUrl}`)
  }
  if (entry.sourceMeta?.license) {
    metaLines.push(`- 许可协议：${entry.sourceMeta.license}`)
  }

  return (
    [
      frontmatter,
      `# ${entry.title}`,
      metaLines.join('\n'),
      `本文版权受限，不提供 Markdown 正文导出。请在网页端在线阅读（${canonicalUrl}）${entry.sourceMeta?.sourceUrl ? `，或访问原文（${entry.sourceMeta.sourceUrl}）` : ''}。`,
    ].join('\n\n') + '\n'
  )
}

function renderSeriesItem(
  series: LibSeries,
  siteUrl: string,
  chapterCounts?: Map<string, number>,
): string {
  const domain = getDomainMeta(series.domain)
  const count = chapterCounts?.get(String(series.id))
  const meta = [
    domain.label,
    SERIES_TYPE_LABELS[series.seriesType],
    SERIES_STATUS_LABELS[series.status],
    count !== undefined ? `${count} 章` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const desc = series.description?.trim() ? ` — ${series.description.trim()}` : ''
  return `- [${series.title}](${siteUrl}/series/${series.slug}) (${meta})${desc}`
}

function renderArticleItem(article: LibEntry, siteUrl: string): string {
  const domain = getDomainMeta(article.domain)
  const difficulty = article.difficulty
    ? DIFFICULTY_META[article.difficulty]?.label
    : null
  const meta = [
    domain.label,
    difficulty,
    article.readingTime ? `${article.readingTime} 分钟` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const tldr = article.aiSummary?.tldr?.trim()
    ? ` — ${article.aiSummary.tldr.trim()}`
    : ''
  return `- [${article.title}](${siteUrl}/articles/${article.slug}) (${meta})${tldr}`
}

function renderGlossaryItem(term: LibGlossary, siteUrl: string): string {
  const domain = getDomainMeta(term.domain)
  const heading =
    term.keepOriginal || term.enTerm.toLowerCase() === term.zhTerm.toLowerCase()
      ? `**${term.enTerm}**`
      : `**${term.enTerm}**（${term.zhTerm}）`
  const def = term.shortDefinition?.trim() ? `：${term.shortDefinition.trim()}` : ''

  let sourceLink = ''
  if (term.sourceEntry && typeof term.sourceEntry === 'object' && term.sourceEntry.slug) {
    const entry = term.sourceEntry
    const anchor = term.sourceAnchor ? `#${term.sourceAnchor}` : ''
    let href: string
    if (
      entry.entryType === 'tutorial' &&
      entry.series &&
      typeof entry.series === 'object' &&
      entry.series.slug
    ) {
      href = `${siteUrl}/series/${entry.series.slug}/${entry.slug}${anchor}`
    } else {
      href = `${siteUrl}/articles/${entry.slug}${anchor}`
    }
    sourceLink = `（来源：[${entry.title}](${href})）`
  }

  return `- ${heading} [${domain.label}]${def}${sourceLink}`
}

async function renderHome(siteUrl: string): Promise<RenderedMarkdownPage> {
  const [seriesList, articles, chapterCounts] = await Promise.all([
    getAllSeries({ limit: 12 }),
    getArticles({ limit: 12 }),
    getSeriesChapterCounts(),
  ])

  const sections: string[] = [
    buildFrontmatter({
      title: SITE_NAME,
      description: SITE_DESCRIPTION,
      url: `${siteUrl}/`,
    }),
    `# ${SITE_NAME}`,
    SITE_DESCRIPTION,
    [
      '## 栏目导航',
      '',
      `- [专题](${siteUrl}/series)：系统化的双语技术教程与合集`,
      `- [文章](${siteUrl}/articles)：单篇深度技术译文与导读`,
      `- [学科](${siteUrl}/topics)：按计算机、人工智能、图形学、数学、物理浏览`,
      `- [术语](${siteUrl}/glossary)：跨学科双语技术术语对照表`,
    ].join('\n'),
    [
      '## 学科',
      '',
      ...DOMAIN_LIST.map(
        (d) =>
          `- [${d.label} (${d.enLabel})](${siteUrl}/topics/${d.value})：${d.description}`,
      ),
    ].join('\n'),
  ]

  if (seriesList.length > 0) {
    sections.push(
      `## 最新专题\n\n${seriesList
        .map((s) => renderSeriesItem(s, siteUrl, chapterCounts))
        .join('\n')}`,
    )
  }

  if (articles.length > 0) {
    sections.push(
      `## 最新文章\n\n${articles
        .map((a) => renderArticleItem(a, siteUrl))
        .join('\n')}`,
    )
  }

  return { status: 200, markdown: sections.join('\n\n') + '\n' }
}

async function renderSeriesIndex(
  searchParams: URLSearchParams,
  siteUrl: string,
): Promise<RenderedMarkdownPage> {
  const domainParam = searchParams.get('domain') || undefined
  const typeParam = searchParams.get('type') || undefined
  const pageParam = Number(searchParams.get('page') || '1')

  const domain: LibDomain | undefined =
    domainParam && isValidDomain(domainParam) ? domainParam : undefined
  const seriesType: SeriesType | undefined =
    typeParam === 'tutorial' || typeParam === 'collection' ? typeParam : undefined
  const page = Number.isFinite(pageParam) && pageParam > 0 ? Math.floor(pageParam) : 1

  const [res, chapterCounts] = await Promise.all([
    getPaginatedSeries({ domain, seriesType, page, limit: 24 }),
    getSeriesChapterCounts(),
  ])

  const sections: string[] = [
    buildFrontmatter({
      title: `专题 · ${SITE_NAME}`,
      url: `${siteUrl}/series`,
      domain: domain ? DOMAIN_MAP[domain].label : undefined,
      page,
      totalDocs: res.totalDocs,
    }),
    '# 专题',
    domain ? `当前筛选学科：${DOMAIN_MAP[domain].label}` : '全部系统化双语技术教程与专题合集。',
    res.docs.length > 0
      ? res.docs.map((s) => renderSeriesItem(s, siteUrl, chapterCounts)).join('\n')
      : '暂无匹配的专题。',
  ]

  return { status: 200, markdown: sections.join('\n\n') + '\n' }
}

async function renderSeriesDetail(
  seriesSlug: string,
  siteUrl: string,
): Promise<RenderedMarkdownPage> {
  const series = await getSeriesBySlug(seriesSlug)
  if (!series) {
    return { status: 404, markdown: '# 404 Not Found\n\n未找到该专题。\n' }
  }

  const chapters = await getSeriesChapters(series.id, series.slug)
  const groups = groupChaptersBySection(series, chapters)
  const domain = getDomainMeta(series.domain)

  const sections: string[] = [
    buildFrontmatter({
      title: series.title,
      url: `${siteUrl}/series/${series.slug}`,
      domain: domain.label,
      seriesType: SERIES_TYPE_LABELS[series.seriesType],
      status: SERIES_STATUS_LABELS[series.status],
      chapters: chapters.length,
    }),
    `# ${series.title}`,
    [
      `- 学科：[${domain.label}](${siteUrl}/topics/${domain.value})`,
      `- 类型：${SERIES_TYPE_LABELS[series.seriesType]}`,
      `- 状态：${SERIES_STATUS_LABELS[series.status]}`,
      `- 章节数：${chapters.length}`,
    ].join('\n'),
  ]

  if (series.description?.trim()) {
    sections.push(series.description.trim())
  }

  const prereqMd = renderPrerequisites(series.prerequisites, siteUrl)
  if (prereqMd) sections.push(prereqMd)

  if (groups.length > 0) {
    const outlineParts: string[] = ['## 目录']
    for (const group of groups) {
      if (groups.length > 1 || group.title !== '全部章节') {
        outlineParts.push(`### ${group.title}`)
      }
      outlineParts.push(
        group.chapters
          .map((ch, idx) => {
            const order = ch.chapterOrder ?? idx + 1
            const rt = ch.readingTime ? `（${ch.readingTime} 分钟）` : ''
            return `${order}. [${ch.title}](${siteUrl}/series/${series.slug}/${ch.slug})${rt}`
          })
          .join('\n'),
      )
    }
    sections.push(outlineParts.join('\n\n'))
  }

  return { status: 200, markdown: sections.join('\n\n') + '\n' }
}

async function renderSeriesChapter(
  seriesSlug: string,
  chapterSlug: string,
  siteUrl: string,
  mode: MarkdownBilingualMode = 'zh',
): Promise<RenderedMarkdownPage> {
  const [series, entry] = await Promise.all([
    getSeriesBySlug(seriesSlug),
    getEntryBySlug(chapterSlug),
  ])

  if (!series || !entry) {
    return { status: 404, markdown: '# 404 Not Found\n\n未找到该章节。\n' }
  }

  const entrySeriesId =
    entry.series && typeof entry.series === 'object'
      ? String(entry.series.id)
      : entry.series
        ? String(entry.series)
        : null
  if (entry.entryType !== 'tutorial' || entrySeriesId !== String(series.id)) {
    return { status: 404, markdown: '# 404 Not Found\n\n未找到该章节。\n' }
  }

  if (isMarkdownExportDisabled(entry, series)) {
    return {
      status: 403,
      markdown: renderRestrictedEntryMarkdown(
        entry,
        `${siteUrl}/series/${series.slug}/${entry.slug}`,
        siteUrl,
        series,
      ),
    }
  }

  const chapters = await getSeriesChapters(series.id, series.slug)
  const ordered = flattenGroupedChapters(groupChaptersBySection(series, chapters))
  const currentIndex = ordered.findIndex((ch) => ch.slug === entry.slug)
  const prevChapter = currentIndex > 0 ? ordered[currentIndex - 1] : null
  const nextChapter =
    currentIndex >= 0 && currentIndex < ordered.length - 1
      ? ordered[currentIndex + 1]
      : null

  return {
    status: 200,
    markdown: renderEntryMarkdown(
      entry,
      `${siteUrl}/series/${series.slug}/${entry.slug}`,
      siteUrl,
      { series, prevChapter, nextChapter, mode },
    ),
  }
}

async function renderArticlesIndex(
  searchParams: URLSearchParams,
  siteUrl: string,
): Promise<RenderedMarkdownPage> {
  const domainParam = searchParams.get('domain') || undefined
  const difficultyParam = searchParams.get('difficulty') || undefined
  const tag = searchParams.get('tag') || undefined
  const pageParam = Number(searchParams.get('page') || '1')

  const domain: LibDomain | undefined =
    domainParam && isValidDomain(domainParam) ? domainParam : undefined
  const difficulty: DifficultyLevel | undefined =
    difficultyParam === 'beginner' ||
    difficultyParam === 'intermediate' ||
    difficultyParam === 'deep'
      ? difficultyParam
      : undefined
  const page = Number.isFinite(pageParam) && pageParam > 0 ? Math.floor(pageParam) : 1

  const res = await getPaginatedArticles({
    domain,
    difficulty,
    tag,
    page,
    limit: 24,
  })

  const sections: string[] = [
    buildFrontmatter({
      title: `文章 · ${SITE_NAME}`,
      url: `${siteUrl}/articles`,
      domain: domain ? DOMAIN_MAP[domain].label : undefined,
      difficulty: difficulty ? DIFFICULTY_META[difficulty].label : undefined,
      tag,
      page,
      totalDocs: res.totalDocs,
    }),
    '# 文章',
    res.docs.length > 0
      ? res.docs.map((a) => renderArticleItem(a, siteUrl)).join('\n')
      : '暂无匹配的文章。',
  ]

  return { status: 200, markdown: sections.join('\n\n') + '\n' }
}

async function renderArticleDetail(
  slug: string,
  siteUrl: string,
  mode: MarkdownBilingualMode = 'zh',
): Promise<RenderedMarkdownPage> {
  const entry = await getEntryBySlug(slug)
  if (!entry || entry.entryType !== 'article') {
    return { status: 404, markdown: '# 404 Not Found\n\n未找到该文章。\n' }
  }

  if (isMarkdownExportDisabled(entry)) {
    return {
      status: 403,
      markdown: renderRestrictedEntryMarkdown(
        entry,
        `${siteUrl}/articles/${entry.slug}`,
        siteUrl,
      ),
    }
  }

  return {
    status: 200,
    markdown: renderEntryMarkdown(entry, `${siteUrl}/articles/${entry.slug}`, siteUrl, {
      mode,
    }),
  }
}

async function renderTopicsIndex(siteUrl: string): Promise<RenderedMarkdownPage> {
  const sections: string[] = [
    buildFrontmatter({
      title: `学科 · ${SITE_NAME}`,
      url: `${siteUrl}/topics`,
    }),
    '# 学科',
    DOMAIN_LIST.map(
      (d) => `- [${d.label} (${d.enLabel})](${siteUrl}/topics/${d.value})：${d.description}`,
    ).join('\n'),
  ]

  return { status: 200, markdown: sections.join('\n\n') + '\n' }
}

async function renderTopicDetail(
  domainParam: string,
  siteUrl: string,
): Promise<RenderedMarkdownPage> {
  if (!isValidDomain(domainParam)) {
    return { status: 404, markdown: '# 404 Not Found\n\n未找到该学科。\n' }
  }

  const meta = DOMAIN_MAP[domainParam]
  const [seriesList, articles, chapterCounts] = await Promise.all([
    getAllSeries({ domain: domainParam, limit: 50 }),
    getArticles({ domain: domainParam, limit: 50 }),
    getSeriesChapterCounts(),
  ])

  const sections: string[] = [
    buildFrontmatter({
      title: `${meta.label} · ${SITE_NAME}`,
      url: `${siteUrl}/topics/${meta.value}`,
      domain: meta.label,
      enLabel: meta.enLabel,
    }),
    `# ${meta.label} (${meta.enLabel})`,
    meta.description,
  ]

  if (seriesList.length > 0) {
    sections.push(
      `## 专题\n\n${seriesList
        .map((s) => renderSeriesItem(s, siteUrl, chapterCounts))
        .join('\n')}`,
    )
  }

  if (articles.length > 0) {
    sections.push(
      `## 文章\n\n${articles.map((a) => renderArticleItem(a, siteUrl)).join('\n')}`,
    )
  }

  return { status: 200, markdown: sections.join('\n\n') + '\n' }
}

async function renderGlossary(
  searchParams: URLSearchParams,
  siteUrl: string,
): Promise<RenderedMarkdownPage> {
  const domainParam = searchParams.get('domain') || undefined
  const domain: LibDomain | undefined =
    domainParam && isValidDomain(domainParam) ? domainParam : undefined

  const terms = await getGlossaryTerms({ domain, limit: 500, includeSource: true })

  const sections: string[] = [
    buildFrontmatter({
      title: `术语 · ${SITE_NAME}`,
      url: `${siteUrl}/glossary`,
      domain: domain ? DOMAIN_MAP[domain].label : undefined,
      totalTerms: terms.length,
    }),
    '# 术语',
    terms.length > 0
      ? terms.map((t) => renderGlossaryItem(t, siteUrl)).join('\n')
      : '暂无术语记录。',
  ]

  return { status: 200, markdown: sections.join('\n\n') + '\n' }
}

export async function renderPageMarkdown(
  pathname: string,
  searchParams: URLSearchParams,
  siteUrl: string,
): Promise<RenderedMarkdownPage> {
  const normalized = pathname.replace(/\/+$/, '') || '/'
  const segments = normalized
    .split('/')
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment))

  if (segments.length === 0) {
    return renderHome(siteUrl)
  }

  const [first, second, third] = segments
  const mode = parseMarkdownMode(searchParams)

  if (first === 'series') {
    if (segments.length === 1) return renderSeriesIndex(searchParams, siteUrl)
    if (segments.length === 2 && second) return renderSeriesDetail(second, siteUrl)
    if (segments.length === 3 && second && third) {
      return renderSeriesChapter(second, third, siteUrl, mode)
    }
  }

  if (first === 'articles') {
    if (segments.length === 1) return renderArticlesIndex(searchParams, siteUrl)
    if (segments.length === 2 && second) return renderArticleDetail(second, siteUrl, mode)
  }

  if (first === 'topics') {
    if (segments.length === 1) return renderTopicsIndex(siteUrl)
    if (segments.length === 2 && second) return renderTopicDetail(second, siteUrl)
  }

  if (first === 'glossary' && segments.length === 1) {
    return renderGlossary(searchParams, siteUrl)
  }

  return { status: 404, markdown: '# 404 Not Found\n' }
}
