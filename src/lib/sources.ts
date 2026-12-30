import type { SourceMeta } from '@/types/cms'

export interface ArticleSourcePlatform {
  key: string
  label: string
  predefined: boolean
}

interface SourcePlatformRule {
  key: string
  label: string
  hosts: string[]
}

/**
 * Synced with preset subscription sources in `www/src/components/LibSourceActions/index.tsx`
 * plus major engineering/research platforms.
 */
const SOURCE_PLATFORM_RULES: SourcePlatformRule[] = [
  // 计算机 (CMS presets)
  { key: 'go', label: 'Go', hosts: ['go.dev'] },
  { key: 'v8', label: 'V8', hosts: ['v8.dev'] },
  { key: 'webdev', label: 'web.dev', hosts: ['web.dev'] },
  { key: 'mdn', label: 'MDN', hosts: ['developer.mozilla.org'] },
  { key: 'rust', label: 'Rust', hosts: ['rust-lang.org'] },
  { key: 'cp-algorithms', label: 'CP-Algorithms', hosts: ['cp-algorithms.com'] },

  // 人工智能 (CMS presets)
  { key: 'huggingface', label: 'Hugging Face', hosts: ['huggingface.co', 'hf.co'] },
  { key: 'distill', label: 'Distill', hosts: ['distill.pub'] },
  { key: 'arxiv', label: 'arXiv', hosts: ['arxiv.org'] },

  // 图形学 (CMS presets)
  { key: 'blender', label: 'Blender', hosts: ['blender.org'] },
  { key: 'reedbeta', label: 'Nathan Reed', hosts: ['reedbeta.com'] },

  // 数学与物理 (CMS presets)
  { key: 'ncafe', label: 'n-Category Café', hosts: ['golem.ph.utexas.edu'] },
  { key: 'betterexplained', label: 'BetterExplained', hosts: ['betterexplained.com'] },
  { key: 'math3ma', label: 'Math3ma', hosts: ['math3ma.com'] },
  { key: 'mwbd', label: 'Math with Bad Drawings', hosts: ['mathwithbaddrawings.com'] },
  { key: 'scipost', label: 'SciPost', hosts: ['scipost.org'] },

  // 原理精读 (CMS presets)
  { key: 'eli', label: 'Eli Bendersky', hosts: ['eli.thegreenplace.net'] },
  { key: 'jvns', label: 'Julia Evans', hosts: ['jvns.ca'] },
  { key: 'samwho', label: 'Sam Rose', hosts: ['samwho.dev'] },
  { key: 'redblob', label: 'Red Blob Games', hosts: ['redblobgames.com'] },
  { key: 'lillog', label: 'Lil’Log', hosts: ['lilianweng.github.io'] },
  { key: 'gundersen', label: 'Gregory Gundersen', hosts: ['gregorygundersen.com'] },
  { key: 'demofox', label: 'Demofox', hosts: ['demofox.org'] },
  { key: 'wronski', label: 'Bart Wronski', hosts: ['bartwronski.com'] },

  // 学术精读 (CMS presets)
  { key: 'bair', label: 'BAIR', hosts: ['bair.berkeley.edu'] },
  { key: 'tao', label: 'Terence Tao', hosts: ['terrytao.wordpress.com'] },
  { key: 'plus', label: 'Plus Magazine', hosts: ['plus.maths.org'] },
  { key: 'quanta', label: 'Quanta Magazine', hosts: ['quantamagazine.org'] },
  { key: 'physicsworld', label: 'Physics World', hosts: ['physicsworld.com'] },

  // 企业工程 (CMS presets)
  { key: 'cloudflare', label: 'Cloudflare', hosts: ['cloudflare.com'] },
  { key: 'tailscale', label: 'Tailscale', hosts: ['tailscale.com'] },
  { key: 'flyio', label: 'Fly.io', hosts: ['fly.io'] },

  // 其他常见大平台
  { key: 'mozilla-hacks', label: 'Mozilla Hacks', hosts: ['hacks.mozilla.org'] },
  { key: 'mozilla', label: 'Mozilla', hosts: ['mozilla.org'] },
  { key: 'react', label: 'React', hosts: ['react.dev'] },
  { key: 'kubernetes', label: 'Kubernetes', hosts: ['kubernetes.io'] },
  { key: 'julia', label: 'Julia', hosts: ['julialang.org'] },
  { key: 'pytorch', label: 'PyTorch', hosts: ['pytorch.org'] },
  { key: 'bevy', label: 'Bevy', hosts: ['bevyengine.org'] },
  { key: 'godot', label: 'Godot', hosts: ['godotengine.org'] },
  { key: 'quantum', label: 'Quantum', hosts: ['quantum-journal.org'] },
  { key: 'vercel', label: 'Vercel', hosts: ['vercel.com'] },
  { key: 'github', label: 'GitHub', hosts: ['github.blog', 'github.com'] },
  { key: 'stripe', label: 'Stripe', hosts: ['stripe.com'] },
  { key: 'shopify', label: 'Shopify', hosts: ['shopify.engineering', 'shopify.com'] },
  { key: 'anthropic', label: 'Anthropic', hosts: ['anthropic.com'] },
  { key: 'openai', label: 'OpenAI', hosts: ['openai.com'] },
  { key: 'deepmind', label: 'DeepMind', hosts: ['deepmind.google', 'deepmind.com'] },
  {
    key: 'google',
    label: 'Google',
    hosts: ['research.google', 'blog.google', 'developer.chrome.com'],
  },
  { key: 'meta', label: 'Meta', hosts: ['ai.meta.com', 'engineering.fb.com'] },
  { key: 'nvidia', label: 'NVIDIA', hosts: ['nvidia.com'] },
  { key: 'microsoft', label: 'Microsoft', hosts: ['microsoft.com', 'devblogs.microsoft.com'] },
  { key: 'figma', label: 'Figma', hosts: ['figma.com'] },
  { key: 'linear', label: 'Linear', hosts: ['linear.app'] },
  { key: 'acm', label: 'ACM', hosts: ['acm.org'] },
  { key: 'mit', label: 'MIT', hosts: ['mit.edu'] },
  { key: 'stanford', label: 'Stanford', hosts: ['stanford.edu'] },
]

/**
 * Maps known GitHub organizations to their actual publisher platform when an article
 * is imported from a GitHub repository without a separate canonicalUrl.
 */
const GITHUB_ORG_TO_PLATFORM_KEY: Record<string, string> = {
  'cp-algorithms': 'cp-algorithms',
  lilianweng: 'lillog',
  huggingface: 'huggingface',
  pytorch: 'pytorch',
  cloudflare: 'cloudflare',
  vercel: 'vercel',
  tailscale: 'tailscale',
  bevyengine: 'bevy',
  godotengine: 'godot',
  blender: 'blender',
  'rust-lang': 'rust',
  golang: 'go',
  kubernetes: 'kubernetes',
  reactjs: 'react',
  julialang: 'julia',
  distillpub: 'distill',
  anthropics: 'anthropic',
  openai: 'openai',
  'google-deepmind': 'deepmind',
}

const SOURCE_BY_KEY = new Map<string, ArticleSourcePlatform>(
  SOURCE_PLATFORM_RULES.map(({ key, label }) => [key, { key, label, predefined: true }]),
)

const HOSTNAME_KEY_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/

function hostMatches(hostname: string, pattern: string): boolean {
  return hostname === pattern || hostname.endsWith(`.${pattern}`)
}

function resolvePlatformFromUrl(rawUrl?: string | null): ArticleSourcePlatform | null {
  if (!rawUrl) return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  try {
    const parsed = new URL(trimmed)
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '')
    if (!hostname) return null

    // For GitHub repository URLs (e.g. github.com/huggingface/blog/...), resolve the
    // owning organization to its actual publisher platform before falling back to GitHub.
    if (hostname === 'github.com' || hostname === 'raw.githubusercontent.com') {
      const org = parsed.pathname.split('/').filter(Boolean)[0]?.toLowerCase()
      const mappedKey = org ? GITHUB_ORG_TO_PLATFORM_KEY[org] : undefined
      if (mappedKey) {
        const mapped = SOURCE_BY_KEY.get(mappedKey)
        if (mapped) return mapped
      }
    }

    for (const rule of SOURCE_PLATFORM_RULES) {
      if (rule.hosts.some((pattern) => hostMatches(hostname, pattern))) {
        return { key: rule.key, label: rule.label, predefined: true }
      }
    }

    if (HOSTNAME_KEY_RE.test(hostname)) {
      return { key: hostname, label: hostname, predefined: false }
    }
  } catch {
    return null
  }

  return null
}

/**
 * Resolves a source platform from an article's sourceMeta (preferring canonicalUrl
 * over sourceUrl so GitHub-imported blogs resolve to their real publishing site).
 */
export function resolveArticleSource(
  sourceMeta?: Pick<SourceMeta, 'canonicalUrl' | 'sourceUrl'> | string | null,
): ArticleSourcePlatform | null {
  if (!sourceMeta) return null
  if (typeof sourceMeta === 'string') {
    return resolvePlatformFromUrl(sourceMeta)
  }

  return (
    resolvePlatformFromUrl(sourceMeta.canonicalUrl) ??
    resolvePlatformFromUrl(sourceMeta.sourceUrl)
  )
}

export function getArticleSourceByKey(key?: string | null): ArticleSourcePlatform | null {
  if (!key) return null
  const normalized = key.trim().toLowerCase()
  if (!normalized) return null

  const predefined = SOURCE_BY_KEY.get(normalized)
  if (predefined) return predefined

  if (HOSTNAME_KEY_RE.test(normalized)) {
    return { key: normalized, label: normalized, predefined: false }
  }

  return null
}
