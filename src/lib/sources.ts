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
  { key: 'mozilla-hacks', label: 'Mozilla Hacks', hosts: ['hacks.mozilla.org'] },
  { key: 'mozilla', label: 'Mozilla', hosts: ['mozilla.org'] },
  { key: 'react', label: 'React', hosts: ['react.dev'] },
  { key: 'rust', label: 'Rust', hosts: ['rust-lang.org'] },
  { key: 'kubernetes', label: 'Kubernetes', hosts: ['kubernetes.io'] },
  { key: 'julia', label: 'Julia', hosts: ['julialang.org'] },

  // 人工智能 (CMS presets)
  { key: 'huggingface', label: 'Hugging Face', hosts: ['huggingface.co', 'hf.co'] },
  { key: 'distill', label: 'Distill', hosts: ['distill.pub'] },
  { key: 'arxiv', label: 'arXiv', hosts: ['arxiv.org'] },
  { key: 'bair', label: 'BAIR', hosts: ['bair.berkeley.edu'] },
  { key: 'pytorch', label: 'PyTorch', hosts: ['pytorch.org'] },

  // 图形学 (CMS presets)
  { key: 'bevy', label: 'Bevy', hosts: ['bevyengine.org'] },
  { key: 'blender', label: 'Blender', hosts: ['blender.org'] },
  { key: 'godot', label: 'Godot', hosts: ['godotengine.org'] },

  // 数学与物理 (CMS presets)
  { key: 'ncafe', label: 'n-Category Café', hosts: ['golem.ph.utexas.edu'] },
  { key: 'tao', label: 'Terence Tao', hosts: ['terrytao.wordpress.com'] },
  { key: 'scipost', label: 'SciPost', hosts: ['scipost.org'] },
  { key: 'quantum', label: 'Quantum', hosts: ['quantum-journal.org'] },

  // 企业工程 (CMS presets)
  { key: 'cloudflare', label: 'Cloudflare', hosts: ['cloudflare.com'] },
  { key: 'vercel', label: 'Vercel', hosts: ['vercel.com'] },
  { key: 'tailscale', label: 'Tailscale', hosts: ['tailscale.com'] },
  { key: 'flyio', label: 'Fly.io', hosts: ['fly.io'] },
  { key: 'github', label: 'GitHub', hosts: ['github.blog', 'github.com'] },
  { key: 'stripe', label: 'Stripe', hosts: ['stripe.com'] },
  { key: 'shopify', label: 'Shopify', hosts: ['shopify.engineering', 'shopify.com'] },

  // 其他常见大平台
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

const SOURCE_BY_KEY = new Map<string, ArticleSourcePlatform>(
  SOURCE_PLATFORM_RULES.map(({ key, label }) => [key, { key, label, predefined: true }]),
)

const HOSTNAME_KEY_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/

function hostMatches(hostname: string, pattern: string): boolean {
  return hostname === pattern || hostname.endsWith(`.${pattern}`)
}

/**
 * Resolves a source platform from an article's original sourceUrl.
 * Matches predefined platforms first; falls back to the cleaned hostname
 * (marked `predefined: false`) so recurring custom sources can surface automatically.
 */
export function resolveArticleSource(sourceUrl?: string | null): ArticleSourcePlatform | null {
  if (!sourceUrl) return null
  const trimmed = sourceUrl.trim()
  if (!trimmed) return null

  try {
    const hostname = new URL(trimmed).hostname.toLowerCase().replace(/^www\./, '')
    if (!hostname) return null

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
