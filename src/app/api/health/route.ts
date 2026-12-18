import { NextResponse } from 'next/server'

export function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'lib',
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  )
}

export function HEAD() {
  return new Response(null, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })
}
