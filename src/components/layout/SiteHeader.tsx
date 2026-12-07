'use client'

import { Menu, Search, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import * as React from 'react'

import { ThemeToggle } from '@/components/layout/ThemeProvider'
import { OPEN_SEARCH_EVENT } from '@/components/search/events'
import { cn } from '@/lib/utils'

const CommandSearch = dynamic(
  () =>
    import('@/components/search/CommandSearch').then((m) => m.CommandSearch),
  { ssr: false },
)

const NAV_ITEMS = [
  { href: '/series', label: '专题' },
  { href: '/articles', label: '文章' },
  { href: '/topics', label: '学科' },
  { href: '/glossary', label: '术语' },
] as const

export function SiteHeader() {
  const pathname = usePathname()
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [searchMounted, setSearchMounted] = React.useState(false)
  const [searchInitialQuery, setSearchInitialQuery] = React.useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)

  const openSearch = React.useCallback((initialQuery = '') => {
    setSearchInitialQuery(initialQuery)
    setSearchMounted(true)
    setSearchOpen(true)
  }, [])

  const handleSearchOpenChange = React.useCallback((nextOpen: boolean) => {
    setSearchOpen(nextOpen)
    if (!nextOpen) {
      setSearchInitialQuery('')
    }
  }, [])

  React.useEffect(() => {
    const onOpenSearch = (e: Event) => {
      const detail = (e as CustomEvent<{ query?: string }>).detail
      openSearch(detail?.query ?? '')
    }
    window.addEventListener(OPEN_SEARCH_EVENT, onOpenSearch)
    return () => window.removeEventListener(OPEN_SEARCH_EVENT, onOpenSearch)
  }, [openSearch])

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (searchOpen) {
          handleSearchOpenChange(false)
        } else {
          openSearch('')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [searchOpen, openSearch, handleSearchOpenChange])

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/75">
        <div className="lib-container flex h-[60px] items-center justify-between gap-4">
          {/* Left: Brand + Primary Navigation */}
          <div className="flex h-full items-center gap-6">
            <Link
              href="/"
              prefetch={false}
              className="group flex items-center gap-2.5 text-foreground transition-opacity hover:opacity-85"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
                className="shrink-0 text-foreground"
              >
                <rect
                  x="2.5"
                  y="3"
                  width="5.5"
                  height="14"
                  rx="1.25"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <rect
                  x="11"
                  y="3"
                  width="6.5"
                  height="14"
                  rx="1.25"
                  fill="currentColor"
                  fillOpacity="0.12"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
              </svg>
              <span className="flex items-baseline gap-1.5 tracking-[-0.02em]">
                <span className="font-mono text-[14.5px] font-semibold">lib</span>
                <span className="text-[13.5px] font-medium text-muted-foreground">
                  文库
                </span>
              </span>
            </Link>

            <span
              aria-hidden="true"
              className="hidden h-4 w-px bg-border/80 md:inline-block"
            />

            <nav aria-label="主导航" className="hidden h-full items-center gap-1 md:flex">
              {NAV_ITEMS.map((item) => {
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    className={cn(
                      'relative flex h-full items-center px-3 text-[13.5px] transition-colors',
                      active
                        ? 'font-medium text-foreground after:absolute after:inset-x-3 after:bottom-[-1px] after:h-[1.5px] after:bg-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </nav>
          </div>

          {/* Right: Search + Theme + Mobile Trigger */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openSearch('')}
              aria-label="打开全局双语搜索"
              className="inline-flex h-9 w-44 items-center justify-between gap-2 rounded-lg bg-muted/55 px-3 text-xs text-muted-foreground transition-colors hover:bg-muted/90 hover:text-foreground sm:w-64 lg:w-72"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={1.65} />
                <span className="truncate">搜索专题、文章或术语...</span>
              </span>
              <kbd className="hidden shrink-0 rounded bg-background/90 px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground sm:inline">
                ⌘K
              </kbd>
            </button>

            <ThemeToggle />

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="展开导航菜单"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-border/80 bg-background px-5 py-3 md:hidden">
            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'rounded-md px-2.5 py-2 text-sm transition-colors',
                      active
                        ? 'bg-muted/70 font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </nav>
          </div>
        )}
      </header>

      {searchMounted && (
        <CommandSearch
          open={searchOpen}
          onOpenChange={handleSearchOpenChange}
          initialQuery={searchInitialQuery}
        />
      )}
    </>
  )
}
