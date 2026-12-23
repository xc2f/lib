import { revalidateTag } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'

import { buildUpstreamHeaders, getAnnotationActor } from '@/lib/annotation-auth'
import { getCmsBaseUrl } from '@/lib/cms'

export async function GET(request: NextRequest) {
  const entrySlug = request.nextUrl.searchParams.get('entrySlug')?.trim()
  const seriesSlug = request.nextUrl.searchParams.get('seriesSlug')?.trim()
  if (!entrySlug && !seriesSlug) {
    return NextResponse.json({ error: 'entrySlug or seriesSlug is required' }, { status: 400 })
  }

  const actor = await getAnnotationActor(request)
  const upstreamUrl = new URL(`${getCmsBaseUrl()}/api/lib/annotations`)
  if (entrySlug) {
    upstreamUrl.searchParams.set('entrySlug', entrySlug)
  } else if (seriesSlug) {
    upstreamUrl.searchParams.set('seriesSlug', seriesSlug)
  }

  try {
    const res = await fetch(upstreamUrl.toString(), {
      method: 'GET',
      headers: buildUpstreamHeaders(actor),
      cache: 'no-store',
    })
    const data = await res.json().catch(() => ({ docs: [], totalDocs: 0 }))
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ error: '无法连接主站 CMS' }, { status: 502 })
  }
}

export async function POST(request: NextRequest) {
  const actor = await getAnnotationActor(request)
  if (!actor.canEdit) {
    return NextResponse.json({ error: '请先解锁编辑权限' }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  try {
    const res = await fetch(`${getCmsBaseUrl()}/api/lib/annotations`, {
      method: 'POST',
      headers: buildUpstreamHeaders(actor),
      body: JSON.stringify(body),
      cache: 'no-store',
    })
    const data = (await res.json().catch(() => ({}))) as {
      doc?: { entrySlug?: string }
      error?: string
    }

    if (res.ok) {
      const slug =
        data.doc?.entrySlug || (typeof body.entrySlug === 'string' ? body.entrySlug.trim() : '')
      if (slug) {
        revalidateTag(`lib-annotations:${slug}`)
      }
      revalidateTag('lib-annotations')
    }

    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ error: '保存划线笔记失败' }, { status: 502 })
  }
}
