import { X } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'

import { ArticleCard } from '@/components/cards/ArticleCard'
import { EmptyState } from '@/components/cards/EmptyState'
import { Pagination } from '@/components/ui/pagination'
import { getArticleFacets, getPaginatedArticles } from '@/lib/cms'
import { DIFFICULTY_META, DOMAIN_LIST, isValidDomain } from '@/lib/domains'
import { cn } from '@/lib/utils'
import type { DifficultyLevel } from '@/types/cms'

export const revalidate = 300

export const metadata: Metadata = {
  title: '文章',
  description: '跨学科单篇技术译文与双语文章，支持按学科、难度与标签筛选。',
}

const ARTICLES_PER_PAGE = 15

interface ArticlesPageProps {
  searchParams: Promise<{
    domain?: string
    difficulty?: string
    tag?: string
    page?: string
  }>
}

function isValidDifficulty(value?: string): value is DifficultyLevel {
  return value === 'beginner' || value === 'intermediate' || value === 'deep'
}

function parsePage(raw?: string): number {
  const n = Number.parseInt(raw ?? '1', 10)
  return Number.isFinite(n) && n > 0 ? n : 1
}

function buildArticlesHref(params: {
  domain?: string
  difficulty?: string
  tag?: string
  page?: number
}): string {
  const sp = new URLSearchParams()
  if (params.domain) sp.set('domain', params.domain)
  if (params.difficulty) sp.set('difficulty', params.difficulty)
  if (params.tag) sp.set('tag', params.tag)
  if (params.page && params.page > 1) sp.set('page', String(params.page))
  const qs = sp.toString()
  return qs ? `/articles?${qs}` : '/articles'
}

export default async function ArticlesPage({ searchParams }: ArticlesPageProps) {
  const {
    domain: rawDomain,
    difficulty: rawDiff,
    tag: rawTag,
    page: rawPage,
  } = await searchParams
  const activeDomain = rawDomain && isValidDomain(rawDomain) ? rawDomain : undefined
  const activeDifficulty = isValidDifficulty(rawDiff) ? rawDiff : undefined
  const activeTag = rawTag?.trim() || undefined
  const currentPage = parsePage(rawPage)

  const [articlesPage, allArticles] = await Promise.all([
    getPaginatedArticles({
      domain: activeDomain,
      difficulty: activeDifficulty,
      tag: activeTag,
      page: currentPage,
      limit: ARTICLES_PER_PAGE,
    }),
    getArticleFacets(500),
  ])
  const articles = articlesPage.docs

  const domainCounts: Record<string, number> = { all: 0 }
  for (const d of DOMAIN_LIST) domainCounts[d.value] = 0
  for (const item of allArticles) {
    if (activeDifficulty && item.difficulty !== activeDifficulty) continue
    if (activeTag && !(item.tags ?? []).some((t) => t.trim() === activeTag)) continue
    domainCounts.all += 1
    domainCounts[item.domain] = (domainCounts[item.domain] ?? 0) + 1
  }

  const tagCounts = new Map<string, number>()
  for (const item of allArticles) {
    for (const t of item.tags ?? []) {
      const clean = t.trim()
      if (!clean) continue
      tagCounts.set(clean, (tagCounts.get(clean) ?? 0) + 1)
    }
  }
  const popularTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)

  return (
    <div className="lib-container pb-4 pt-10 sm:pb-6 sm:pt-12">
      <div className="space-y-1.5">
        <div className="lib-eyebrow">ARTICLES</div>
        <h1 className="lib-page-title">文章</h1>
        <p className="text-sm text-muted-foreground">
          单篇译文与技术文章，可按学科、难度或标签筛选。
        </p>
      </div>

      {/* Unified underline tab bar */}
      <div className="mt-8 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-4 md:border-b md:border-border">
          <div className="lib-no-scrollbar flex flex-nowrap items-center gap-5 overflow-x-auto border-b border-border text-[13.5px] md:border-b-0">
            <Link
              href={buildArticlesHref({ difficulty: activeDifficulty, tag: activeTag })}
              className={cn(
                'relative shrink-0 whitespace-nowrap pb-3 transition-colors',
                !activeDomain
                  ? 'font-medium text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-[1.5px] after:bg-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              全部{' '}
              <span className="tabular-nums text-xs opacity-65">
                {domainCounts.all ?? 0}
              </span>
            </Link>
            {DOMAIN_LIST.map((d) => {
              const active = activeDomain === d.value
              return (
                <Link
                  key={d.value}
                  href={buildArticlesHref({
                    domain: d.value,
                    difficulty: activeDifficulty,
                    tag: activeTag,
                  })}
                  className={cn(
                    'relative shrink-0 whitespace-nowrap pb-3 transition-colors',
                    active
                      ? 'font-medium text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-[1.5px] after:bg-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {d.shortLabel}{' '}
                  <span className="tabular-nums text-xs opacity-65">
                    {domainCounts[d.value] ?? 0}
                  </span>
                </Link>
              )
            })}
          </div>

          <div className="flex shrink-0 items-center gap-4 text-xs md:pb-3">
            <Link
              href={buildArticlesHref({ domain: activeDomain, tag: activeTag })}
              className={cn(
                !activeDifficulty
                  ? 'font-medium text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              全部难度
            </Link>
            {(['beginner', 'intermediate', 'deep'] as const).map((level) => {
              const active = activeDifficulty === level
              return (
                <Link
                  key={level}
                  href={buildArticlesHref({
                    domain: activeDomain,
                    difficulty: level,
                    tag: activeTag,
                  })}
                  className={cn(
                    active
                      ? 'font-medium text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {DIFFICULTY_META[level].label}
                </Link>
              )
            })}
          </div>
        </div>

        {popularTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <span className="text-muted-foreground">标签：</span>
            {activeTag && (
              <Link
                href={buildArticlesHref({
                  domain: activeDomain,
                  difficulty: activeDifficulty,
                })}
                className="inline-flex items-center gap-0.5 rounded-md bg-rose-500/[0.08] px-1.5 py-0.5 font-medium text-rose-600 transition-colors hover:bg-rose-500/15 dark:bg-rose-500/15 dark:text-rose-400 dark:hover:bg-rose-500/25"
              >
                <X className="h-3 w-3 shrink-0" strokeWidth={2} />
                <span>清除 #{activeTag}</span>
              </Link>
            )}
            {popularTags.map(([tag]) => {
              const active = activeTag === tag
              return (
                <Link
                  key={tag}
                  href={buildArticlesHref({
                    domain: activeDomain,
                    difficulty: activeDifficulty,
                    tag: active ? undefined : tag,
                  })}
                  className={cn(
                    'transition-colors',
                    active
                      ? 'font-medium text-primary'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  #{tag}
                </Link>
              )
            })}
          </div>
        )}
      </div>

      {articles.length > 0 ? (
        <>
          <div className="mt-3 divide-y divide-border/80">
            {articles.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
          <Pagination
            page={articlesPage.page}
            totalPages={articlesPage.totalPages}
            totalItems={articlesPage.totalDocs}
            itemUnit="篇文章"
            getPageHref={(p) =>
              buildArticlesHref({
                domain: activeDomain,
                difficulty: activeDifficulty,
                tag: activeTag,
                page: p,
              })
            }
          />
        </>
      ) : (
        <div className="mt-8">
          <EmptyState
            title="没有找到匹配的文章"
            description="试试放宽筛选条件。"
            actionHref="/articles"
            actionLabel="重置筛选"
          />
        </div>
      )}
    </div>
  )
}
