import type {
  DifficultyLevel,
  LibDomain,
  SeriesStatus,
  SeriesType,
} from '@/types/cms'

export interface DomainMeta {
  value: LibDomain
  label: string
  shortLabel: string
  enLabel: string
  description: string
}

export const DOMAIN_LIST: DomainMeta[] = [
  {
    value: 'cs',
    label: '计算机与工程',
    shortLabel: '计算机',
    enLabel: 'Computer Science',
    description: '编程语言、编译器、操作系统与分布式工程。',
  },
  {
    value: 'ai',
    label: '人工智能',
    shortLabel: 'AI',
    enLabel: 'Artificial Intelligence',
    description: '大语言模型、Agent 设计、推理与深度学习。',
  },
  {
    value: 'graphics',
    label: '计算机图形学',
    shortLabel: '图形学',
    enLabel: 'Computer Graphics',
    description: '渲染管线、光线追踪、物理材质与着色器。',
  },
  {
    value: 'math',
    label: '数学',
    shortLabel: '数学',
    enLabel: 'Mathematics',
    description: '线性代数、概率统计、微积分与优化方法。',
  },
  {
    value: 'physics',
    label: '物理',
    shortLabel: '物理',
    enLabel: 'Physics',
    description: '力学、电磁学、光学传输与数值仿真。',
  },
]

export const DOMAIN_MAP: Record<LibDomain, DomainMeta> = Object.fromEntries(
  DOMAIN_LIST.map((item) => [item.value, item]),
) as Record<LibDomain, DomainMeta>

export function isValidDomain(value: string): value is LibDomain {
  return value in DOMAIN_MAP
}

export function getDomainMeta(domain: string): DomainMeta {
  if (isValidDomain(domain)) {
    return DOMAIN_MAP[domain]
  }
  return DOMAIN_MAP.cs
}

export const DIFFICULTY_META: Record<
  DifficultyLevel,
  { label: string; enLabel: string }
> = {
  beginner: { label: '入门', enLabel: 'Beginner' },
  intermediate: { label: '进阶', enLabel: 'Intermediate' },
  deep: { label: '硬核', enLabel: 'Deep Dive' },
}

export const SERIES_TYPE_LABELS: Record<SeriesType, string> = {
  tutorial: '教程',
  collection: '合集',
}

export const SERIES_STATUS_LABELS: Record<SeriesStatus, string> = {
  ongoing: '连载中',
  completed: '已完结',
}
