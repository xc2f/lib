import { revalidatePath, revalidateTag } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'

interface RevalidatePayload {
  collection?: 'lib-entries' | 'lib-series' | 'lib-glossary' | 'lib-annotations'
  operation?: 'create' | 'update' | 'delete'
  slug?: string
  paths?: string[]
  tags?: string[]
}

function isAuthorized(request: NextRequest): boolean {
  const expectedSecret = process.env.REVALIDATE_WEBHOOK_SECRET?.trim()
  if (!expectedSecret) {
    // Allow local dev testing when no secret is configured
    return process.env.NODE_ENV !== 'production'
  }

  const headerSecret = request.headers.get('x-revalidate-secret')?.trim()
  const authHeader = request.headers.get('authorization')?.trim()
  const bearerSecret = authHeader?.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : undefined

  return headerSecret === expectedSecret || bearerSecret === expectedSecret
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: RevalidatePayload = {}
  try {
    body = (await request.json()) as RevalidatePayload
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  const paths = Array.from(
    new Set((body.paths ?? []).filter((p): p is string => typeof p === 'string' && p.startsWith('/'))),
  )
  const tags = Array.from(
    new Set((body.tags ?? []).filter((t): t is string => typeof t === 'string' && t.length > 0)),
  )

  for (const tag of tags) {
    revalidateTag(tag)
  }

  for (const path of paths) {
    revalidatePath(path)
  }

  return NextResponse.json({
    revalidated: true,
    collection: body.collection ?? null,
    operation: body.operation ?? null,
    paths,
    tags,
    timestamp: new Date().toISOString(),
  })
}
