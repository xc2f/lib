import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare'
import type { NextConfig } from 'next'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

if (process.env.NODE_ENV === 'development') {
  initOpenNextCloudflareForDev()
}

const nextConfig: NextConfig = {
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Heavy reader libraries are loaded lazily in browser useEffect only;
      // exclude them from the Cloudflare Worker server bundle to stay well
      // within Worker memory and CPU limits.
      config.resolve.alias = {
        ...config.resolve.alias,
        [path.resolve(__dirname, 'src/lib/shiki')]: false,
        [path.resolve(__dirname, 'src/lib/katex')]: false,
        [path.resolve(__dirname, 'src/lib/katex-css')]: false,
        'shiki/core': false,
        'shiki/engine/javascript': false,
        'react-markdown': false,
        'rehype-katex': false,
        'remark-gfm': false,
        'remark-math': false,
        'remark-cjk-friendly': false,
        'remark-cjk-friendly-gfm-strikethrough': false,
      }
    }
    return config
  },
}

export default nextConfig
