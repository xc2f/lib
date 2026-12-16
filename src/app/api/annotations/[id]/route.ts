import { revalidateTag } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'

import { buildUpstreamHeaders, getAnnotationActor } from '@/lib/annotation-auth'
import { getCmsBaseUrl } from '@/lib/cms'

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const actor = await getAnnotationActor(request)
  if (!actor.canEdit) {
    return NextResponse.json({ error: '请先解锁编辑权限' }, { status: 401 })
  }

  const { id } = await context.params
  if (!id) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  try {
    const res = await fetch(
      `${getCmsBaseUrl()}/api/lib/annotations/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: buildUpstreamHeaders(actor),
        body: JSON.stringify(body),
        cache: 'no-store',
      },
    )
    const data = (await res.json().catch(() => ({}))) as {
      doc?: { entrySlug?: string }
      error?: string
    }

    if (res.ok) {
      if (data.doc?.entrySlug) {
        revalidateTag(`lib-annotations:${data.doc.entrySlug}`)
      }
      revalidateTag('lib-annotations')
    }

    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ error: '更新划线笔记失败' }, { status: 502 })
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const actor = await getAnnotationActor(request)
  if (!actor.canEdit) {
    return NextResponse.json({ error: '请先解锁编辑权限' }, { status: 401 })
  }

  const { id } = await context.params
  if (!id) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }

  try {
    const res = await fetch(
      `${getCmsBaseUrl()}/api/lib/annotations/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: buildUpstreamHeaders(actor),
        cache: 'no-store',
      },
    )
    const data = (await res.json().catch(() => ({}))) as {
      entrySlug?: string
      error?: string
    }

    if (res.ok) {
      if (data.entrySlug) {
        revalidateTag(`lib-annotations:${data.entrySlug}`)
      }
      revalidateTag('lib-annotations')
    }

    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ error: '删除划线笔记失败' }, { status: 502 })
  }
}
