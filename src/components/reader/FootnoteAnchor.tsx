'use client'

import * as React from 'react'

function jumpToElementInstant(
  e: React.MouseEvent<HTMLAnchorElement>,
  targetId: string,
) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
  const target = document.getElementById(targetId)
  if (!target) return
  e.preventDefault()
  target.scrollIntoView({ behavior: 'instant', block: 'start' })
  try {
    window.history.replaceState(null, '', `#${targetId}`)
  } catch {
    // Ignore history errors
  }
}

interface FootnoteAnchorProps {
  id: string
  number: number | string
}

export function FootnoteRefLink({ id, number }: FootnoteAnchorProps) {
  const targetId = `fn-${id}`
  return (
    <sup className="not-prose ml-0.5 align-super">
      <a
        id={`fnref-${id}`}
        href={`#${targetId}`}
        onClick={(e) => jumpToElementInstant(e, targetId)}
        aria-label={`跳转到注释 ${number}`}
        title={`查看注释 ${number}`}
        className="inline-block scroll-mt-24 cursor-pointer rounded bg-primary/[0.08] px-1 py-px font-sans text-[0.72em] font-medium leading-none tabular-nums text-primary no-underline transition-colors hover:bg-primary/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        [{number}]
      </a>
    </sup>
  )
}

export function FootnoteBackLink({ id, number }: FootnoteAnchorProps) {
  const targetId = `fnref-${id}`
  return (
    <a
      href={`#${targetId}`}
      onClick={(e) => jumpToElementInstant(e, targetId)}
      aria-label={`返回正文注释 ${number}`}
      title="返回正文"
      className="inline-flex shrink-0 cursor-pointer items-center rounded bg-primary/[0.08] px-1.5 py-0.5 font-sans text-xs font-medium leading-none tabular-nums text-primary no-underline transition-colors hover:bg-primary/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      [{number}]
    </a>
  )
}
