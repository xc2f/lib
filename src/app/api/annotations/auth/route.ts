import { NextResponse, type NextRequest } from 'next/server'

import {
  ANNOTATION_SESSION_COOKIE,
  createAdminSessionValue,
  getAnnotationActor,
  getAnnotationToken,
  getSessionCookieOptions,
  verifyPasscode,
} from '@/lib/annotation-auth'

const UNLOCK_HINT_COOKIE = 'lib_ann_unlocked'

function getHintCookieOptions(maxAge?: number) {
  return {
    ...getSessionCookieOptions(),
    httpOnly: false,
    ...(maxAge !== undefined ? { maxAge } : {}),
  }
}

export async function GET(request: NextRequest) {
  const actor = await getAnnotationActor(request)
  const response = NextResponse.json({
    unlocked: actor.canEdit,
    role: actor.role,
    configured: Boolean(getAnnotationToken()),
  })
  if (!actor.canEdit && request.cookies.get(UNLOCK_HINT_COOKIE)) {
    response.cookies.set(UNLOCK_HINT_COOKIE, '', getHintCookieOptions(0))
  } else if (actor.canEdit && !request.cookies.get(UNLOCK_HINT_COOKIE)) {
    response.cookies.set(UNLOCK_HINT_COOKIE, '1', getHintCookieOptions())
  }
  return response
}

export async function POST(request: NextRequest) {
  if (!getAnnotationToken()) {
    return NextResponse.json(
      { error: '服务端未配置 LIB_ANNOTATION_TOKEN' },
      { status: 503 },
    )
  }

  let body: { passcode?: unknown }
  try {
    body = (await request.json()) as { passcode?: unknown }
  } catch {
    return NextResponse.json({ error: '无效请求体' }, { status: 400 })
  }

  const passcode = typeof body.passcode === 'string' ? body.passcode : ''
  if (!verifyPasscode(passcode)) {
    return NextResponse.json({ error: '口令错误' }, { status: 401 })
  }

  const sessionValue = await createAdminSessionValue()
  if (!sessionValue) {
    return NextResponse.json({ error: '会话签发失败' }, { status: 500 })
  }

  const response = NextResponse.json({ unlocked: true, role: 'admin' })
  response.cookies.set(ANNOTATION_SESSION_COOKIE, sessionValue, getSessionCookieOptions())
  response.cookies.set(UNLOCK_HINT_COOKIE, '1', getHintCookieOptions())
  return response
}

export async function DELETE() {
  const response = NextResponse.json({ unlocked: false, role: 'guest' })
  response.cookies.set(ANNOTATION_SESSION_COOKIE, '', {
    ...getSessionCookieOptions(),
    maxAge: 0,
  })
  response.cookies.set(UNLOCK_HINT_COOKIE, '', getHintCookieOptions(0))
  return response
}
