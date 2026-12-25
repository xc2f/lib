import type { NextRequest } from 'next/server'

function escapeSvg(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []

  const lines: string[] = []
  let current = ''

  for (const char of clean) {
    const weight = /[\u0000-\u00ff]/.test(char) ? 0.55 : 1
    const currentWeight = Array.from(current).reduce(
      (sum, c) => sum + (/[\u0000-\u00ff]/.test(c) ? 0.55 : 1),
      0,
    )
    if (currentWeight + weight > maxCharsPerLine) {
      lines.push(current.trim())
      current = char
      if (lines.length >= maxLines) break
    } else {
      current += char
    }
  }

  if (lines.length < maxLines && current.trim()) {
    lines.push(current.trim())
  }

  if (lines.length === maxLines && clean.length > lines.join('').length + 2) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`
  }

  return lines
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const title = (searchParams.get('title') || 'Lib 文库').slice(0, 120)
  const eyebrow = (searchParams.get('eyebrow') || 'LIB 文库').slice(0, 48)
  const subtitle = (searchParams.get('subtitle') || '中英双语技术文库').slice(0, 160)

  const titleLines = wrapText(title, 18, 3)
  const subtitleLines = wrapText(subtitle, 34, 2)

  const titleStartY = titleLines.length >= 3 ? 225 : 250
  const titleTspans = titleLines
    .map(
      (line, idx) =>
        `<text x="84" y="${titleStartY + idx * 66}" font-size="48" font-weight="600" fill="#1c1917" letter-spacing="-0.8">${escapeSvg(line)}</text>`,
    )
    .join('\n  ')

  const subtitleStartY = titleStartY + titleLines.length * 66 + 24
  const subtitleTspans = subtitleLines
    .map(
      (line, idx) =>
        `<text x="84" y="${subtitleStartY + idx * 36}" font-size="24" font-weight="400" fill="#57534e">${escapeSvg(line)}</text>`,
    )
    .join('\n  ')

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#fcfaf7"/>
  <rect x="36" y="36" width="1128" height="558" rx="16" fill="#ffffff" stroke="#e7e5e4" stroke-width="1.5"/>
  <g font-family="system-ui, -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif">
    <text x="84" y="132" font-size="18" font-weight="600" fill="#78716c" letter-spacing="1.8">${escapeSvg(eyebrow)}</text>
    <line x1="84" y1="154" x2="156" y2="154" stroke="#d6d3d1" stroke-width="2"/>
    ${titleTspans}
    ${subtitleTspans}
    <line x1="84" y1="518" x2="1116" y2="518" stroke="#f0eeeb" stroke-width="1.5"/>
    <text x="84" y="558" font-size="20" font-weight="600" fill="#292524">Lib 文库</text>
    <text x="192" y="558" font-size="18" fill="#78716c">lib.xc2f.com · 双语技术阅读</text>
  </g>
</svg>`

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  })
}
