# Lib 文库

跨学科双语技术文库前端（`lib.xc2f.com`），基于 Next.js 15 App Router 构建，数据层复用主站 Payload CMS，部署于 Cloudflare Workers。

## 核心特性

- **四态双语阅读体验**：支持「中文 / 原文 / 中英 / 英中」四态视图切换（持久化至 `localStorage`，非输入状态下按 `B` 键可快速切换，切换时自动锚定当前阅读位置防跳动）；单语模式下点击段落、标题左侧或提示框语言图标可平滑展开/收起对照文本；代码块、公式块与插图免双语折叠干扰。
- **划线笔记与专题汇总**：
  - 支持多色正文高亮与 Markdown + KaTeX 批注（公开阅读 / 口令解锁编辑与私有笔记）；
  - 右侧栏「笔记」Tab 提供保留行内公式与代码的紧凑预览，点击带批注条目可平滑定位并自动打开原文旁完整弹层，支持单篇及整本专题导出 Markdown。
- **钉住对照系统**：
  - 支持对公式、代码、插图、提示框、小节标题、段落以及正文划选摘录一键钉住，或按 `P` 进入拖拽框选打包多个区块；
  - 桌面端支持弹出自由拖拽/缩放/贴边分屏浮窗，专题内跨章节持久保留，并提供本地存储空间管理弹窗。
- **专注阅读细节**：
  - 专题章节页支持桌面端一键收起/展开左侧章节目录（状态持久化），收起后自动切换为宽裕的 `760px` 两栏阅读布局；
  - 移动端提供智能显隐底部单条悬浮工具栏（章节、目录、视图、笔记、内嵌钉住计数与回到顶部）；
  - 目录、钉住、笔记与回到顶部等大幅跳转后，底部自动提供「返回刚才位置」浮条（支持 `Alt + ←`）；
  - 插图支持点击灯箱放大查看，正文英文术语自动识别下划线并支持点击查看释义。
- **跨学科排版**：针对 Cloudflare Workers CPU 限制优化，采用首屏 SSR 切片 + 客户端按需懒加载 **Shiki**（`shiki/core` + 纯 JS 引擎双主题高亮）与 **KaTeX**（行内与块级数学公式），支持 CJK 友好 Markdown 渲染。
- **导读与原著溯源**：展示无框原著引用信息与可折叠 AI 导读（摘要、可跳转/检索的前置知识、编号要点）。
- **主题自适应**：支持「跟随系统 / 浅色 / 深色」三态切换，实时监听系统 `prefers-color-scheme` 变化，无首屏闪烁。
- **双语术语与全局搜索**：支持按学科（计算机、人工智能、图形学、数学、物理）筛选与同词多义归组；`Cmd/Ctrl + K` 支持中英文分词检索与相关性排序，并提供站内术语 / 维基百科 / Google 延伸检索入口。
- **精准缓存同步与 SEO**：采用 ISR 静态缓存，提供 `/api/revalidate` 供主站 Payload CMS 精准刷新路径与缓存标签；支持 Markdown 内容协商（`/api/markdown`）及动态 `sitemap.xml` / `robots.txt`。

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
| `/api/annotations` · `/api/annotations/[id]` · `/api/annotations/auth` | 划线笔记读写与口令鉴权 BFF 接口 |
| `/api/markdown` | 面向 Agent/客户端的 Markdown 文本导出接口 |
| `/api/health` | 健康检查接口 |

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
| `CMS_REVALIDATE_SECONDS` | 默认 ISR 缓存秒数 | `3600` |
| `LIB_ANNOTATION_TOKEN` | 划线笔记写入主站 CMS 的 Bearer 令牌 | `dev_annotation_token` |
| `CMS_API_SECRET` | 可选共享密钥（`X-Lib-Api-Secret`，用于生产 CMS WAF 校验） | 留空 |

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
