export interface AgentSkillDefinition {
  name: string
  type: 'skill-md'
  description: string
  content: string
}

export const LIB_RESEARCH_SKILL: AgentSkillDefinition = {
  name: 'lib-research',
  type: 'skill-md',
  description:
    'Search and read bilingual technical articles, tutorial series, and glossary entries from Lib 文库 (lib.xc2f.com) via public JSON search and Markdown content negotiation.',
  content: `---
name: lib-research
description: Search and read bilingual technical articles, tutorial series, and glossary entries from Lib 文库 (lib.xc2f.com) via public JSON search and Markdown content negotiation.
---

# Lib 文库 Research Skill

Use this workflow when searching or reading technical content on **Lib 文库** (\`https://lib.xc2f.com\`).

## 1. Discover site structure

- Fetch \`https://lib.xc2f.com/llms.txt\` for an up-to-date overview of sections, disciplines, latest series, and latest articles.
- Fetch \`https://lib.xc2f.com/.well-known/api-catalog\` for RFC 9727 API discovery and \`https://lib.xc2f.com/api-openapi.json\` for the OpenAPI 3.1 schema.

## 2. Search before crawling

Query the public search endpoint instead of scraping HTML pages:

\`\`\`http
GET https://lib.xc2f.com/api/search?q=<query>&domain=<optional>&limit=18
\`\`\`

- Supported \`domain\` values: \`cs\`, \`ai\`, \`graphics\`, \`math\`, \`physics\`.
- Supported \`entryType\` values: \`article\`, \`tutorial\`.
- Each result item includes \`kind\` (\`article\` | \`chapter\` | \`series\` | \`glossary\`), \`title\`, \`domain\`, \`href\`, and \`snippet\`.

## 3. Read pages as clean Markdown

Every public page URL supports HTTP content negotiation. Send \`Accept: text/markdown\` to receive structured Markdown with YAML frontmatter, AI Brief, code blocks, LaTeX math, and an \`X-Markdown-Tokens\` header:

\`\`\`bash
curl -H "Accept: text/markdown" https://lib.xc2f.com/articles/<slug>
curl -H "Accept: text/markdown" "https://lib.xc2f.com/articles/<slug>?mode=en"
curl -H "Accept: text/markdown" https://lib.xc2f.com/series/<seriesSlug>
curl -H "Accept: text/markdown" https://lib.xc2f.com/series/<seriesSlug>/<chapterSlug>
curl -H "Accept: text/markdown" https://lib.xc2f.com/glossary
\`\`\`

For article and chapter pages, pass an optional \`mode\` parameter (\`zh\` | \`en\` | \`zh-en\` | \`en-zh\`, default \`zh\`).

## 4. Respect Content Signals

Check \`https://lib.xc2f.com/robots.txt\` and \`Content-Signal\` response headers (\`ai-train=no, search=yes, ai-input=yes\`). Real-time search and agent grounding are permitted; model training is opted out.
`,
}

export const AGENT_SKILLS: AgentSkillDefinition[] = [LIB_RESEARCH_SKILL]

export async function sha256Digest(content: string): Promise<string> {
  const bytes = new TextEncoder().encode(content)
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes)
  const hex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return `sha256:${hex}`
}
