# Lib 文库

跨学科中英双语技术文库前端（`lib.xc2f.com`），基于 Next.js 15 App Router 构建，数据层复用主站 Payload CMS，部署于 Cloudflare Workers。

## 核心特性

- **双语阅读体验**：支持「中文 / 双语」视图切换（持久化至 `localStorage`）；中文模式下悬停或点击段落右侧 `EN` 徽章可随时展开/固定英文原文；代码块、公式块与插图免双语折叠干扰。
- **跨学科排版**：服务端渲染 **Shiki**（`shiki/core` + 纯 JS 引擎按需加载 20 种常用语言，双主题高亮）与 **KaTeX**（行内与块级数学公式）。
- **导读与原著溯源**：展示原著信息与可折叠导读（摘要、前置知识、要点，已明确标注 AI 生成范围）。
- **跨学科术语库**：支持按学科（计算机、AI、图形学、数学、物理）筛选与检索，同词多义自动归组并支持学科间「另见」交叉跳转。
- **全局双语搜索**：`Cmd/Ctrl + K` 同时检索中英文标题、正文、专题系列与术语库。
- **精准缓存同步**：采用 ISR 静态缓存，提供 `/api/revalidate` 供主站 Payload CMS 在发布/更新时精准刷新对应路径与缓存标签。
- **SEO 支持**：内置动态 `sitemap.xml` 与 `robots.txt`。

## 路由概览

| 路由 | 说明 |
| --- | --- |
| `/` | 文库首页（学科入口、专题系列、最新长文、常用术语） |
| `/series` | 专题系列列表（支持按学科、教程/合集筛选） |
| `/series/[seriesSlug]` | 单系列首页（简介、前置知识、分组章节目录） |
| `/series/[seriesSlug]/[chapterSlug]` | 三栏章节阅读页（左目录树 / 中正文与上下章 / 右大纲与双语切换） |
| `/articles` | 深度长文列表（支持按学科、难度、标签筛选） |
| `/articles/[slug]` | 单栏沉浸式长文阅读页（`max-w-[720px]` + 右侧大纲 + 同领域推荐） |
| `/topics` · `/topics/[domain]` | 学科领域枢纽（聚合该学科的专题、长文与术语） |
| `/glossary` | 全站双语术语词典 |
| `/api/revalidate` | Payload CMS Webhook 缓存刷新接口 |
| `/api/search` | 全局双语检索接口 |

## 本地开发

环境要求：Node.js >= 22，pnpm >= 10。

```bash
# 1. 安装依赖
pnpm install

# 2. 配置环境变量（默认连接本地 localhost:3000 的主站 CMS）
cp .env.example .env.local

# 3. 启动开发服务器（默认端口 3001）
pnpm dev
```

### 环境变量

| 变量名 | 说明 | 本地默认值 |
| --- | --- | --- |
| `CMS_API_URL` | 主站 Payload CMS 地址 | `http://localhost:3000` |
| `NEXT_PUBLIC_SITE_URL` | 当前文库站点 URL（用于 SEO / Sitemap） | `http://localhost:3001` |
| `REVALIDATE_WEBHOOK_SECRET` | `/api/revalidate` 校验密钥（需与主站一致） | `dev-revalidate-secret` |
| `CMS_REVALIDATE_SECONDS` | 默认 ISR 缓存秒数 | `300` |

## 部署到 Cloudflare Workers

项目已集成 `@opennextjs/cloudflare` 与 `wrangler.jsonc`。

```bash
# 类型检查
pnpm typecheck

# 构建 Workers 产物（输出至 .open-next/）
pnpm cf:build

# 本地 workerd 预览
pnpm cf:preview

# 部署到 Cloudflare Workers
pnpm cf:deploy
```

### 线上联调清单

1. 核对 `wrangler.jsonc` 中的 `CMS_API_URL` 与 `NEXT_PUBLIC_SITE_URL`。
2. 写入 Revalidate 密钥：
   ```bash
   pnpm exec wrangler secret put REVALIDATE_WEBHOOK_SECRET
   ```
3. 在 Cloudflare Dashboard 为 Worker `lib` 绑定自定义域名 `lib.<主域名>`。
4. 在主站 Payload CMS 线上环境变量中配置：
   ```env
   REVALIDATE_WEBHOOK_URL=https://lib.<主域名>/api/revalidate
   REVALIDATE_WEBHOOK_SECRET=<与 Worker 一致的密钥>
   ```

## 内容声明

文章顶部的导读由 AI 根据正文生成，中文正文由 AI 翻译；如译文与原著存在出入，请以英文原文为准。
