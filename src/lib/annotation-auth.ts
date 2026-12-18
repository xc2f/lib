import type { NextRequest } from 'next/server'

import { getCmsApiSecret } from '@/lib/cms'
import type { AnnotationActorRole } from '@/types/cms'

export const ANNOTATION_SESSION_COOKIE = 'lib_annotation_session'
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30 // 30 days

export interface AnnotationActor {
  userId: string | null
  role: AnnotationActorRole
  canEdit: boolean
}

export function getAnnotationToken(): string | null {
  const token = process.env.LIB_ANNOTATION_TOKEN?.trim()
  return token && token.length > 0 ? token : null
}

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const aBytes = enc.encode(a)
  const bBytes = enc.encode(b)
  if (aBytes.length !== bBytes.length) return false
  let diff = 0
  for (let i = 0; i < aBytes.length; i += 1) {
    diff |= aBytes[i] ^ bBytes[i]
  }
  return diff === 0
}

async function signPayload(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload))
  const bytes = new Uint8Array(sig)
  let hex = ''
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0')
  }
  return hex
}

export function verifyPasscode(passcode: string): boolean {
  const secret = getAnnotationToken()
  if (!secret || !passcode) return false
  return constantTimeEqual(passcode.trim(), secret)
}

export async function createAdminSessionValue(): Promise<string | null> {
  const secret = getAnnotationToken()
  if (!secret) return null
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS
  const payload = `admin.${exp}`
  const sig = await signPayload(payload, secret)
  return `${payload}.${sig}`
}

/**
 * Resolves the current annotation actor from the incoming request.
 *
 * Current phase: validates the HttpOnly admin passcode cookie.
 * Future phase (GitHub / Google / Email login): replace the internals of this
 * function to inspect the authenticated user session and return `{ userId, role: 'member', canEdit: true }`.
 */
export async function getAnnotationActor(request: NextRequest): Promise<AnnotationActor> {
  const secret = getAnnotationToken()
  if (!secret) {
    return { userId: null, role: 'guest', canEdit: false }
  }

  const rawCookie = request.cookies.get(ANNOTATION_SESSION_COOKIE)?.value
  if (!rawCookie) {
    return { userId: null, role: 'guest', canEdit: false }
  }

  const parts = rawCookie.split('.')
  if (parts.length !== 3) {
    return { userId: null, role: 'guest', canEdit: false }
  }

  const [role, expStr, providedSig] = parts
  if (role !== 'admin' || !/^\d+$/.test(expStr)) {
    return { userId: null, role: 'guest', canEdit: false }
  }

  const exp = Number(expStr)
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return { userId: null, role: 'guest', canEdit: false }
  }

  const expectedSig = await signPayload(`${role}.${expStr}`, secret)
  if (!constantTimeEqual(providedSig, expectedSig)) {
    return { userId: null, role: 'guest', canEdit: false }
  }

  return {
    userId: null,
    role: 'admin',
    canEdit: true,
  }
}

export function buildUpstreamHeaders(actor: AnnotationActor): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  }
  const apiSecret = getCmsApiSecret()
  if (apiSecret) {
    headers['X-Lib-Api-Secret'] = apiSecret
  }
  const token = getAnnotationToken()
  if (actor.canEdit && token) {
    headers.Authorization = `Bearer ${token}`
    headers['x-actor-role'] = actor.role === 'member' ? 'member' : 'admin'
    if (actor.userId) {
      headers['x-actor-user-id'] = actor.userId
    }
  }
  return headers
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  }
}
