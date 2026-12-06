# Lib 文库

跨学科双语技术文库前端（`lib.xc2f.com`），基于 Next.js 15 App Router 构建，数据层复用主站 Payload CMS，部署于 Cloudflare Workers。

## 核心特性

- **双语阅读体验**：支持「中文 / 双语」视图切换（持久化至 `localStorage`，非输入状态下按 `B` 键可快速切换）；中文模式下点击段落、标题或提示框右侧 `EN` 徽章可平滑展开/收起原文；代码块、公式块与插图免双语折叠干扰。
- **专注阅读细节**：
  - 专题章节页支持桌面端一键收起/展开左侧章节目录（状态持久化），收起后自动切换为宽裕的 `760px` 两栏阅读布局；
  - 右侧大纲随滚动高亮当前小节并自动滚入视野；标题 `#` 锚点点击自动复制小节链接；
  - 插图支持点击灯箱放大查看（锁定背景滚动并展示图注）；全局右下角提供轻量回到顶部按钮。
- **跨学科排版**：服务端渲染 **Shiki**（`shiki/core` + 纯 JS 引擎按需加载常用语言，双主题高亮）与 **KaTeX**（行内与块级数学公式），支持 CJK 友好 Markdown 渲染。
- **导读与原著溯源**：展示无框原著引用信息与可折叠 AI 导读（摘要、可跳转/检索的前置知识、编号要点）。
- **主题自适应**：支持「跟随系统 / 浅色 / 深色」三态切换，实时监听系统 `prefers-color-scheme` 变化，无首屏闪烁。
- **双语术语与全局搜索**：支持按学科（计算机、人工智能、图形学、数学、物理）筛选与同词多义归组；`Cmd/Ctrl + K` 支持中英文分词检索与相关性排序，并提供术语库 / 维基百科 / Google 延伸检索入口。
- **精准缓存同步与 SEO**：采用 ISR 静态缓存，提供 `/api/revalidate` 供主站 Payload CMS 精准刷新路径与缓存标签；内置动态 `sitemap.xml` 与 `robots.txt`。

## 路由概览

| 路由 | 说明 |
| --- | --- |
| `/` | 文库首页（学科入口、专题、最新文章、常用术语） |
| `/series` | 专题列表（支持按学科、教程/合集筛选） |
| `/series/[seriesSlug]` | 单专题首页（简介、开始阅读、前置知识、分组章节目录） |
| `/series/[seriesSlug]/[chapterSlug]` | 章节阅读页（可收起左目录树 / 正文与上下章 / 右大纲与双语切换） |
| `/articles` | 文章列表（支持按学科、难度、标签筛选） |
| `/articles/[slug]` | 单篇阅读页（`760px` 黄金行宽 + 右侧大纲 + 同领域推荐） |
| `/topics` · `/topics/[domain]` | 学科枢纽（聚合该学科的专题、文章与术语） |
| `/glossary` | 双语术语词典 |
| `/api/revalidate` | Payload CMS Webhook 缓存刷新接口 |
| `/api/search` | 全局双语分词检索接口 |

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

中文译文由 AI 辅助翻译，细节请以原文为准。
