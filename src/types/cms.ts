export type LibDomain = 'cs' | 'ai' | 'graphics' | 'math' | 'physics'

export type SeriesType = 'tutorial' | 'collection'
export type SeriesStatus = 'ongoing' | 'completed'
export type EntryType = 'article' | 'tutorial'
export type DifficultyLevel = 'beginner' | 'intermediate' | 'deep'
export type HeadingLevel = 'h2' | 'h3' | 'h4'
export type CalloutVariant = 'note' | 'warning' | 'translator'

export interface MediaSize {
  url?: string | null
  width?: number | null
  height?: number | null
  mimeType?: string | null
  filename?: string | null
}

export interface MediaDoc {
  id: number | string
  alt?: string | null
  url?: string | null
  thumbnailURL?: string | null
  filename?: string | null
  mimeType?: string | null
  width?: number | null
  height?: number | null
  focalX?: number | null
  focalY?: number | null
  sizes?: {
    thumbnail?: MediaSize
    medium?: MediaSize
    large?: MediaSize
    og?: MediaSize
  }
}

export interface BiParagraphBlock {
  id?: string
  blockType: 'biParagraph'
  zh?: string | null
  en?: string | null
  translatorNote?: string | null
}

export interface BiHeadingBlock {
  id?: string
  blockType: 'biHeading'
  level: HeadingLevel
  zh?: string | null
  en?: string | null
  anchor?: string | null
}

export interface CodeBlock {
  id?: string
  blockType: 'codeBlock'
  language: string
  filename?: string | null
  highlightLines?: string | null
  code: string
  caption?: string | null
}

export interface MathBlock {
  id?: string
  blockType: 'mathBlock'
  latex: string
  caption?: string | null
}

export interface CalloutBlock {
  id?: string
  blockType: 'callout'
  variant: CalloutVariant
  collapsible?: boolean | null
  zh?: string | null
  en?: string | null
}

export interface FigureBlock {
  id?: string
  blockType: 'figureBlock'
  image: MediaDoc | number | string | null
  caption?: string | null
  alt?: string | null
}

export type ContentBlock =
  | BiParagraphBlock
  | BiHeadingBlock
  | CodeBlock
  | MathBlock
  | CalloutBlock
  | FigureBlock

export interface SourceMeta {
  originalTitle?: string | null
  author?: string | null
  publishedDate?: string | null
  sourceUrl?: string | null
  canonicalUrl?: string | null
  techVersion?: string | null
  license?: string | null
  disableMarkdownExport?: boolean | null
}

export interface AiKeyTakeaway {
  id?: string
  heading: string
  detail: string
}

export interface PrerequisiteReference {
  relationTo: 'lib-entries' | 'lib-series' | 'lib-glossary' | string
  value:
    | number
    | string
    | {
        id?: number | string
        slug?: string
        title?: string
        entryType?: EntryType
        series?: LibSeries | number | string | null
        domain?: LibDomain
        enTerm?: string
        zhTerm?: string
      }
}

export interface PrerequisiteItem {
  id?: string
  text: string
  linkType?: 'none' | 'reference' | 'custom' | null
  url?: string | null
  newTab?: boolean | null
  reference?: PrerequisiteReference | null
}

export interface AiSummary {
  tldr?: string | null
  prerequisites?: PrerequisiteItem[] | null
  keyTakeaways?: AiKeyTakeaway[] | null
}

export interface LibSeries {
  id: number | string
  title: string
  slug: string
  domain: LibDomain
  seriesType: SeriesType
  status: SeriesStatus
  description?: string | null
  prerequisites?: PrerequisiteItem[] | null
  coverImage?: MediaDoc | number | string | null
  disableMarkdownExport?: boolean | null
  sectionGroups?: Array<{ id?: string; title: string }> | null
  createdAt: string
  updatedAt: string
}

export interface LibEntry {
  id: number | string
  title: string
  slug: string
  domain: LibDomain
  entryType: EntryType
  series?: LibSeries | number | string | null
  sectionGroup?: string | null
  chapterOrder?: number | null
  publishedAt?: string | null
  contentBlocks?: ContentBlock[] | null
  sourceMeta?: SourceMeta | null
  aiSummary?: AiSummary | null
  difficulty?: DifficultyLevel | null
  readingTime?: number | null
  originalOnly?: boolean | null
  tags?: string[] | null
  _status?: 'draft' | 'published'
  createdAt: string
  updatedAt: string
}

export interface LibGlossary {
  id: number | string
  enTerm: string
  domain: LibDomain
  zhTerm: string
  keepOriginal?: boolean | null
  shortDefinition?: string | null
  sourceEntry?: LibEntry | number | string | null
  sourceHeading?: string | null
  sourceAnchor?: string | null
  termKey?: string | null
  createdAt: string
  updatedAt: string
}

export type LibAnnotationColor = 'amber' | 'sage' | 'sky' | 'rose'
export type LibAnnotationLang = 'zh' | 'en' | 'note'
export type LibAnnotationVisibility = 'public' | 'private'
export type AnnotationActorRole = 'admin' | 'member' | 'guest'

export interface LibAnnotationAnchor {
  blockId: string
  lang: LibAnnotationLang
  startOffset: number
  endOffset: number
  exact: string
  prefix: string
  suffix: string
}

export interface LibAnnotation {
  id: string
  entrySlug: string
  ownerId: string | null
  color: LibAnnotationColor
  visibility: LibAnnotationVisibility
  note: string
  anchor: LibAnnotationAnchor
  createdAt: string
  updatedAt: string
}

export interface PayloadListResponse<T> {
  docs: T[]
  totalDocs: number
  limit: number
  totalPages: number
  page: number
  pagingCounter: number
  hasPrevPage: boolean
  hasNextPage: boolean
  prevPage: number | null
  nextPage: number | null
}

export interface TocItem {
  id: string
  level: HeadingLevel
  zh: string
  en?: string | null
}

export interface ChapterGroup {
  title: string
  chapters: LibEntry[]
}

export interface CmsSearchEntryResult {
  id: number | string
  type: 'entry'
  title: string
  originalTitle: string | null
  slug: string
  domain: LibDomain
  entryType: EntryType
  difficulty: DifficultyLevel | null
  readingTime: number
  publishedAt: string | null
  tags: string[]
  series: { id: number | string; slug: string; title: string } | null
  sectionGroup: string | null
  matchedField: 'title' | 'originalTitle' | 'tags' | 'summary' | 'heading' | 'content' | 'code'
  matchedAnchor: string | null
  snippet: string
  score: number
}

export interface CmsSearchSeriesResult {
  id: number | string
  type: 'series'
  title: string
  slug: string
  domain: LibDomain
  seriesType: SeriesType
  status: SeriesStatus
  snippet: string
  score: number
}

export interface CmsSearchGlossaryResult {
  id: number | string
  type: 'glossary'
  enTerm: string
  zhTerm: string
  domain: LibDomain
  keepOriginal: boolean
  shortDefinition: string | null
  snippet: string
  score: number
}

export type CmsSearchResultItem =
  | CmsSearchEntryResult
  | CmsSearchSeriesResult
  | CmsSearchGlossaryResult

export interface CmsSearchResponse {
  query: string
  page: number
  limit: number
  total: number
  counts: {
    entries: number
    series: number
    glossary: number
  }
  entries: CmsSearchEntryResult[]
  series: CmsSearchSeriesResult[]
  glossary: CmsSearchGlossaryResult[]
  items: CmsSearchResultItem[]
}
