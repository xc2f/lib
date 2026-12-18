'use client'

import { ArrowRight, ArrowUpRight, Search } from 'lucide-react'
import Link from 'next/link'

import { openGlobalSearch } from '@/components/search/events'
import { cn } from '@/lib/utils'
import type { PrerequisiteItem } from '@/types/cms'

function isExternalUrl(href: string): boolean {
  return /^https?:\/\//i.test(href)
}

interface ResolvedLink {
  href: string
  external: boolean
  newTab: boolean
}

function resolvePrerequisiteLink(item: PrerequisiteItem): ResolvedLink | null {
  if (item.linkType === 'none') return null

  if (item.reference && typeof item.reference.value === 'object' && item.reference.value) {
    const { relationTo, value } = item.reference

    if (relationTo === 'lib-series' && value.slug) {
      return {
        href: `/series/${value.slug}`,
        external: false,
        newTab: Boolean(item.newTab),
      }
    }

    if (relationTo === 'lib-entries' && value.slug) {
      const seriesSlug =
        value.series && typeof value.series === 'object' ? value.series.slug : null
      const href =
        value.entryType === 'tutorial' && seriesSlug
          ? `/series/${seriesSlug}/${value.slug}`
          : `/articles/${value.slug}`
      return {
        href,
        external: false,
        newTab: Boolean(item.newTab),
      }
    }

    if (relationTo === 'lib-glossary') {
      const term = value.enTerm || value.zhTerm
      if (term) {
        const sp = new URLSearchParams()
        if (value.domain) sp.set('domain', value.domain)
        sp.set('q', term)
        return {
          href: `/glossary?${sp.toString()}`,
          external: false,
          newTab: Boolean(item.newTab),
        }
      }
    }
  }

  const customHref = item.url?.trim() || item.href?.trim()
  if (customHref) {
    const external = isExternalUrl(customHref)
    return {
      href: customHref,
      external,
      newTab: item.newTab ?? external,
    }
  }

  return null
}

const CHIP_CLASS =
  'group/chip inline-flex items-center gap-1.5 rounded-lg border border-border/75 bg-background/95 px-2.5 py-1 text-[12.5px] leading-snug text-foreground/85 shadow-[0_1px_2px_rgba(0,0,0,0.025)] transition-all duration-150 hover:-translate-y-[0.5px] hover:border-primary/35 hover:bg-primary/[0.04] hover:text-primary hover:shadow-[0_4px_12px_-6px_hsl(var(--primary)/0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background dark:bg-muted/40 dark:hover:border-primary/45 dark:hover:bg-primary/[0.1]'

interface PrerequisiteChipProps {
  item: PrerequisiteItem
  className?: string
}

export function PrerequisiteChip({ item, className }: PrerequisiteChipProps) {
  const label = item.text.trim()
  const resolved = resolvePrerequisiteLink(item)

  if (resolved) {
    const icon = resolved.external ? (
      <ArrowUpRight
        className="h-3 w-3 shrink-0 opacity-45 transition-all duration-150 group-hover/chip:-translate-y-0.5 group-hover/chip:translate-x-0.5 group-hover/chip:opacity-100"
        strokeWidth={1.75}
      />
    ) : (
      <ArrowRight
        className="h-3 w-3 shrink-0 opacity-45 transition-all duration-150 group-hover/chip:translate-x-0.5 group-hover/chip:opacity-100"
        strokeWidth={1.75}
      />
    )

    if (resolved.external) {
      return (
        <a
          href={resolved.href}
          target={resolved.newTab ? '_blank' : undefined}
          rel={resolved.newTab ? 'noopener noreferrer' : undefined}
          title={`前往「${label}」`}
          className={cn(CHIP_CLASS, className)}
        >
          <span>{label}</span>
          {icon}
        </a>
      )
    }

    return (
      <Link
        href={resolved.href}
        target={resolved.newTab ? '_blank' : undefined}
        rel={resolved.newTab ? 'noopener noreferrer' : undefined}
        title={`前往「${label}」`}
        className={cn(CHIP_CLASS, className)}
      >
        <span>{label}</span>
        {icon}
      </Link>
    )
  }

  const glossaryHref = `/glossary?q=${encodeURIComponent(label)}`

  return (
    <Link
      href={glossaryHref}
      data-no-nav-progress=""
      title={`搜索「${label}」相关内容或查看术语`}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          return
        }
        e.preventDefault()
        openGlobalSearch(label)
      }}
      className={cn(CHIP_CLASS, className)}
    >
      <span>{label}</span>
      <Search
        className="h-3 w-3 shrink-0 opacity-35 transition-opacity duration-150 group-hover/chip:opacity-90"
        strokeWidth={1.75}
      />
    </Link>
  )
}
