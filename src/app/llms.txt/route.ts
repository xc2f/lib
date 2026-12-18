import { getAllSeries, getArticles } from '@/lib/cms'
import { DOMAIN_LIST, getDomainMeta } from '@/lib/domains'
import { CONTENT_SIGNAL_HEADER } from '@/lib/markdownNegotiation'

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://lib.xc2f.com'
).replace(/\/+$/, '')

async function buildLlmsTxt(): Promise<string> {
  const [seriesList, articles] = await Promise.all([
    getAllSeries({ limit: 10 }),
    getArticles({ limit: 10 }),
  ])

  const sections: string[] = [
    '# Lib 文库',
    [
      '> Lib 文库是一个跨学科中英双语技术文库，涵盖计算机、人工智能、图形学、数学与物理。',
      '>',
      '> Lib is a bilingual (Chinese/English) technical library covering Computer Science, Artificial Intelligence, Computer Graphics, Mathematics, and Physics.',
    ].join('\n'),
    '向任意公开页面 URL 发送 `Accept: text/markdown` 请求头可直接获取结构化 Markdown 正文（附带 YAML frontmatter 与 `X-Markdown-Tokens` 响应头）。检索内容优先使用 `GET /api/search?q=<query>`。',
    [
      '## 栏目导航',
      '',
      `- [专题](${SITE_URL}/series): 系统化的双语技术教程与合集。`,
      `- [文章](${SITE_URL}/articles): 单篇深度技术译文与导读。`,
      `- [学科](${SITE_URL}/topics): 按五大一级学科浏览全部内容。`,
      `- [术语](${SITE_URL}/glossary): 跨学科中英双语技术术语对照表。`,
    ].join('\n'),
    [
      '## 学科',
      '',
      ...DOMAIN_LIST.map(
        (d) =>
          `- [${d.label} (${d.enLabel})](${SITE_URL}/topics/${d.value}): ${d.description}`,
      ),
    ].join('\n'),
  ]

  if (seriesList.length > 0) {
    sections.push(
      [
        '## 最新专题',
        '',
        ...seriesList.map((s) => {
          const domain = getDomainMeta(s.domain)
          const desc = s.description?.trim() ? `: ${s.description.trim()}` : ''
          return `- [${s.title}](${SITE_URL}/series/${s.slug}) [${domain.label}]${desc}`
        }),
      ].join('\n'),
    )
  }

  if (articles.length > 0) {
    sections.push(
      [
        '## 最新文章',
        '',
        ...articles.map((a) => {
          const domain = getDomainMeta(a.domain)
          const tldr = a.aiSummary?.tldr?.trim() ? `: ${a.aiSummary.tldr.trim()}` : ''
          return `- [${a.title}](${SITE_URL}/articles/${a.slug}) [${domain.label}]${tldr}`
        }),
      ].join('\n'),
    )
  }

  sections.push(
    [
      '## 公开 API 与发现入口',
      '',
      `- [API Catalog](${SITE_URL}/.well-known/api-catalog): RFC 9727 机器可读 API 目录。`,
      `- [OpenAPI 3.1](${SITE_URL}/api-openapi.json): 公开接口请求参数与响应结构。`,
      `- [API 参考文档](${SITE_URL}/api-reference.txt): 纯文本接口与 Markdown 协商说明。`,
      `- [Agent Skills Index](${SITE_URL}/.well-known/agent-skills/index.json): Agent Skills 发现索引。`,
      `- [Sitemap](${SITE_URL}/sitemap.xml): 全站页面索引。`,
    ].join('\n'),
  )

  return sections.join('\n\n') + '\n'
}

export async function GET() {
  const body = await buildLlmsTxt()
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Signal': CONTENT_SIGNAL_HEADER,
      'Cache-Control': 'public, max-age=300, s-maxage=600',
    },
  })
}

export function HEAD() {
  return new Response(null, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Signal': CONTENT_SIGNAL_HEADER,
      'Cache-Control': 'public, max-age=300, s-maxage=600',
    },
  })
}
