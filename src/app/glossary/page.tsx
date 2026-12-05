import type { Metadata } from 'next'

import { GlossaryBrowser } from '@/components/glossary/GlossaryBrowser'
import { getGlossaryTerms } from '@/lib/cms'

export const revalidate = 300

export const metadata: Metadata = {
  title: '双语术语库',
  description: '跨学科隔离的专业名词中英对照词典，支持按学科切换与实时检索。',
}

interface GlossaryPageProps {
  searchParams: Promise<{ domain?: string; q?: string }>
}

export default async function GlossaryPage({ searchParams }: GlossaryPageProps) {
  const { domain, q } = await searchParams
  const terms = await getGlossaryTerms({ limit: 500 })

  return (
    <div className="lib-container space-y-8 py-12">
      <div className="space-y-1.5">
        <div className="lib-eyebrow">GLOSSARY</div>
        <h1 className="lib-page-title">双语术语库</h1>
        <p className="text-sm text-muted-foreground">
          同一英文词在不同学科常有不同译法（如 Normal 在图形学译作「法线」，在数学译作「正态」），这里按学科分开记录。
        </p>
      </div>

      <GlossaryBrowser terms={terms} initialDomain={domain} initialQuery={q ?? ''} />
    </div>
  )
}
