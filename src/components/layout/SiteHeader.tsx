'use client'

import { Command, Menu, Search, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import * as React from 'react'

import { SCROLL_ANCHOR_ADJUSTED_EVENT } from '@/components/bilingual/BilingualProvider'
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
  const [mobileHidden, setMobileHidden] = React.useState(false)
  const [shortcutPlatform, setShortcutPlatform] = React.useState<'mac' | 'other' | null>(null)

  React.useEffect(() => {
    setMobileHidden(false)
    setMobileMenuOpen(false)
  }, [pathname])

  React.useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 639px)')

    const getClampedScrollY = () => {
      const maxScrollY = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      )
      return Math.min(Math.max(window.scrollY, 0), maxScrollY)
    }

    let lastY = getClampedScrollY()
    let ticking = false

    const updateVisibility = () => {
      if (!mobileQuery.matches) {
        setMobileHidden(false)
        lastY = getClampedScrollY()
        ticking = false
        return
      }

      const currentY = getClampedScrollY()
      const delta = currentY - lastY

      if (currentY < 64) {
        setMobileHidden(false)
        lastY = currentY
      } else if (delta > 12) {
        setMobileHidden(true)
        lastY = currentY
      } else if (delta < -10) {
        setMobileHidden(false)
        lastY = currentY
      }
      ticking = false
    }

    const onScroll = () => {
      if (!mobileQuery.matches) return
      if (!ticking) {
        ticking = true
        window.requestAnimationFrame(updateVisibility)
      }
    }

    const onMediaChange = (e: MediaQueryListEvent) => {
      lastY = getClampedScrollY()
      if (!e.matches) {
        setMobileHidden(false)
      }
    }

    const onAnchorAdjusted = () => {
      lastY = getClampedScrollY()
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener(SCROLL_ANCHOR_ADJUSTED_EVENT, onAnchorAdjusted)
    mobileQuery.addEventListener('change', onMediaChange)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener(SCROLL_ANCHOR_ADJUSTED_EVENT, onAnchorAdjusted)
      mobileQuery.removeEventListener('change', onMediaChange)
    }
  }, [])

  React.useEffect(() => {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
    const platform = nav.userAgentData?.platform || navigator.platform || navigator.userAgent
    setShortcutPlatform(/mac|iphone|ipad|ipod/i.test(platform) ? 'mac' : 'other')
  }, [])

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

  const hideOnMobile = mobileHidden && !mobileMenuOpen && !searchOpen

  return (
    <>
      <div
        aria-hidden="true"
        className="lib-print-hidden h-[calc(61px+env(safe-area-inset-top))] shrink-0"
      />
      <header
        className={cn(
          'fixed inset-x-0 top-0 z-40 w-full border-b border-border/90 bg-background/85 pt-[env(safe-area-inset-top)] shadow-[0_1px_0_hsl(var(--border)/0.35)] backdrop-blur-md transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none supports-[backdrop-filter]:bg-background/80',
          hideOnMobile
            ? '-translate-y-full pointer-events-none opacity-0 sm:pointer-events-auto sm:translate-y-0 sm:opacity-100'
            : 'opacity-100',
        )}
      >
        <div className="lib-container flex h-[60px] items-center justify-between gap-4">
          {/* Left: Brand + Primary Navigation */}
          <div className="flex h-full items-center gap-6">
            <Link
              href="/"
              prefetch={false}
              className="group flex shrink-0 items-center whitespace-nowrap text-foreground transition-opacity hover:opacity-85"
            >
              <span className="font-serif text-[17px] font-semibold leading-none tracking-[-0.02em] text-foreground">
                Lib <span className="lib-brand-cjk">文库</span>
              </span>
            </Link>

            <span
              aria-hidden="true"
              className="hidden h-4 w-px bg-border md:inline-block"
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
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-transparent px-0 text-xs text-muted-foreground transition-all hover:bg-muted/70 hover:text-foreground active:scale-95 sm:w-64 sm:justify-between sm:border sm:border-border/85 sm:bg-muted/70 sm:px-3 sm:[box-shadow:var(--surface-recessed)] sm:hover:border-foreground/20 sm:hover:bg-card/90 sm:active:scale-100 lg:w-72"
            >
              <span className="hidden min-w-0 items-center gap-2 truncate sm:inline-flex">
                <Search className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={1.65} />
                <span className="truncate">搜索专题、文章或术语...</span>
              </span>
              <Search className="h-3.5 w-3.5 shrink-0 opacity-75 sm:hidden" strokeWidth={1.65} />
              {shortcutPlatform && (
                <kbd
                  aria-hidden="true"
                  className={cn(
                    'hidden h-5 shrink-0 items-center rounded-[5px] border border-border bg-card px-1.5 font-sans font-medium leading-none text-muted-foreground shadow-[0_1px_0_hsl(var(--border))] sm:inline-flex',
                    shortcutPlatform === 'mac' ? 'gap-[3px] text-[11px]' : 'gap-1 text-[10.5px]',
                  )}
                >
                  {shortcutPlatform === 'mac' ? (
                    <>
                      <Command className="h-[10.5px] w-[10.5px]" strokeWidth={2.15} />
                      <span>K</span>
                    </>
                  ) : (
                    <>
                      <span>Ctrl</span>
                      <span>K</span>
                    </>
                  )}
                </kbd>
              )}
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
          <div className="border-t border-border/80 bg-card px-5 py-3 shadow-[0_12px_28px_-12px_rgba(28,24,18,0.14)] dark:shadow-[0_16px_32px_-12px_rgba(0,0,0,0.65)] md:hidden">
            <nav aria-label="移动端主导航" className="flex flex-col gap-1">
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
                      'rounded-lg px-3 py-2.5 text-sm transition-colors',
                      active
                        ? 'bg-primary/[0.08] font-medium text-primary'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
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
