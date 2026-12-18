import { LIB_RESEARCH_SKILL } from '@/lib/agentSkills'

export const dynamic = 'force-static'

export function GET() {
  return new Response(LIB_RESEARCH_SKILL.content, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  })
}
