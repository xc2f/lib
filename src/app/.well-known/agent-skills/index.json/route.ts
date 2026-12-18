import { AGENT_SKILLS, sha256Digest } from '@/lib/agentSkills'

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://lib.xc2f.com'
).replace(/\/+$/, '')

const SCHEMA_URL = 'https://schemas.agentskills.io/discovery/0.2.0/schema.json'

export const dynamic = 'force-static'

export async function GET() {
  const skills = await Promise.all(
    AGENT_SKILLS.map(async (skill) => ({
      name: skill.name,
      type: skill.type,
      description: skill.description,
      url: `${SITE_URL}/.well-known/agent-skills/${skill.name}/SKILL.md`,
      digest: await sha256Digest(skill.content),
    })),
  )

  return new Response(
    JSON.stringify(
      {
        $schema: SCHEMA_URL,
        skills,
      },
      null,
      2,
    ) + '\n',
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      },
    },
  )
}
