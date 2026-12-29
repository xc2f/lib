---
name: lib-frontend
description: >-
  Guide for developing, styling, and maintaining the Lib 文库 Next.js bilingual
  technical library frontend (reader components, Payload CMS integration,
  search, theme system, and Cloudflare Workers deployment). Use when adding
  or modifying UI components, reader blocks, CMS queries, or styles in this repo.
---

# Lib 文库前端开发与维护指南

本 Skill 提供在 `lib` 仓库中修改阅读器、接入 CMS 字段、维护搜索与部署的标准流程。

## 关键目录结构

- `src/app/` — App Router 页面与 API 路由（`/series`、`/articles`、`/topics`、`/glossary`、`/rss.xml`、`/llms.txt`、`/api/search`、`/api/revalidate`、`/api/annotations/*`、`/api/markdown`、`/api/og`、`/api/health`）
- `src/components/reader/` — 阅读器核心组件：
  - 正文渲染：`BiRenderer`、`BiRendererClient`、`BiParagraphView`、`BiHeadingView`、`BiCalloutView`、`CodeBlockView`、`MathBlockView`、`FigureBlockView`、`InlineMarkdown`、`ClientRichMarkdown`、`FootnoteAnchor`
  - 导读、偏好与元信息：`AiSummaryCard`、`SourceMetaCard`、`PrerequisiteChip`、`ReaderPreferencesProvider`、`ReaderSidebarControls`、`ArticleFooterActions`、`ReadingHistoryTracker`
  - 划线笔记：`AnnotationProvider`、`AnnotationLayer`、`AnnotationList`
  - 钉住对照：`PinnedBlocksProvider`、`PinnedReferenceList`、`PinnedReferenceOverlays`、`PinnedStorageManagerModal`
  - 术语与导航：`GlossaryHighlightLayer`、`ReaderSidebarPanel`、`TableOfContents`、`SeriesSidebar`、`SeriesChapterShell`、`SeriesDirectoryWorkspace`、`SeriesReadingProgress`、`MobileReaderDock`
- `src/components/layout/` — 全局框架（`SiteHeader`、`SiteFooter`、`ThemeProvider`、`BackToTop`、`NavigationProgress`、`KeyboardShortcutsModal`）
- `src/components/search/` — 全局双语搜索弹窗（`CommandSearch`，事件与触发函数位于 `events.ts`）
- `src/lib/` — 数据与渲染工具（`cms.ts`、`domains.ts`、`markdown.ts`、`shiki.ts`、`katex.ts`、`katex-css.ts`、`annotations.ts`、`annotation-auth.ts`、`pinned-storage.ts`、`glossaryHighlight.ts`、`footnotes.ts`、`internalLinks.ts`、`reading-progress.ts`、`renderMarkdown.ts`、`markdownNegotiation.ts`、`rss.ts`、`agentSkills.ts`、`utils.ts`）
- `src/types/cms.ts` — Payload CMS 文档与区块类型定义

## UI 视觉与排版体系（精装纸墨学术感）

### 色彩与表面层级（`src/app/globals.css`）

- **浅色纸墨极性**：页面底 `--background: 40 24% 96.4%`（暖纸）略深于卡片面 `--card: 40 33% 99.4%`（象牙白），边框 `--border: 34 12% 89%`（克制发丝线），主色 `--primary: 222 58% 36%`（牛津靛）。
- **深色炭灰极性**：页面底 `--background: 230 9% 8%`，卡片面 `--card: 230 8% 11.4%`，边框 `--border: 230 8% 17.5%`，暖羊皮纸字色 `--foreground: 38 18% 92%`。
- **表面工具类**：
  - `.lib-surface` / `.lib-surface-interactive`：卡片与独立块（`border-border/80 bg-card` + `--surface-elevated`，悬停 `hover:border-foreground/15` + `--surface-elevated-hover`）；
  - `.lib-surface-recessed`：搜索框、字号/视图分段槽等凹陷控件；
  - `.lib-surface-popover`：所有浮层与弹条（**必须实色 `bg-card`**，避免暖纸底下半透明透字）；
  - `.lib-plate`：导读卡片、提示框、译者注等嵌入式内容板；
  - `@media print` 自动清除所有阴影。
- **克制圆角与单框原则**：
  - 悬浮控件（`MobileReaderDock`、`SelectionToolbar`、`SelectionPinToolbar`、`BackToTop`、「返回刚才位置」浮条、框选提示）统一为 `rounded-xl` 外框 + `rounded-lg` 内部按钮；`rounded-full` 仅用于天然圆形元素（选色点、状态圆点、进度细条、大图灯箱关闭钮）。
  - 钉住浮窗卡片采用单框原则（仅外层 `.lib-surface` 有边，内部代码/公式/提示不再套框）；`AiSummaryCard` 使用均匀四边 `lib-plate rounded-xl`（不加粗左蓝边避免收起态弯成括号），核心要点之间用留白间距替代 `divide-y`。

### 字体度量与正文排版

- **衬线展示 + 无衬线正文**：`src/app/layout.tsx` 自托管加载 `@fontsource-variable/newsreader`（`--font-newsreader`），并通过 `declarations` 配置 `size-adjust: 108%`、`ascent-override: 84%`、`descent-override: 22%`、`line-gap-override: 0%`；`globals.css` 声明 `Lib CJK Serif` 将 `font-weight: 600–900` 显式绑定到 `Songti SC Bold` / `Source Han Serif SC SemiBold` 等粗体，并设置 `size-adjust: 95%`、`ascent-override: 95%`、`descent-override: 25%`，解决 macOS `Songti SC` 在 `600` 下回退细体及行框裁切中文顶部的问题。
- **衬线适用范围**：仅用于 `.lib-page-title`、`.lib-section-title`、文章/章节/卡片/翻页/分组标题、`h2` 小节标题与 `Lib 文库` 品牌字标；正文、目录、侧栏与 UI 控件保持 `Inter` + `PingFang SC`。
- **品牌字标 `Lib 文库`**：顶栏、首页主标题、页脚统一为单色同粗细 `font-serif font-semibold text-foreground`，仅对 `文库` 加轻度光学补偿（`relative -top-[0.115em] text-[0.88em]`）。
- **正文链接**：`InlineMarkdown`、`FootnoteAnchor`、`BiRendererClient` 与 `tailwind.config.ts` 统一 `text-primary underline decoration-primary/55 decoration-[1px] underline-offset-[3px] transition-colors hover:decoration-primary` 及 `[&_a_code]:text-primary`。

### 列表、分隔符与避坑清单

- **`divide-y` 弯角陷阱**：任何 `divide-y` 容器内，禁止直接给子元素加 `rounded-*`（横线两端会向下弯折）；必须用无圆角元素包裹圆角 hover 行（如 `hover:bg-card/85 rounded-xl`）。
- **行内分隔点**：元信息中的 `·` / `/` 统一使用 `text-muted-foreground/45`，不要用 `text-border`。
- **一级页面顶部留白**：首页、专题、文章、学科、术语列表页统一使用 `py-10 sm:py-12`，切换导航时标题水平位置完全对齐。

## 常见改动流程

### 1. 修改或新增阅读器区块

1. 若 CMS 新增区块或字段，先在 `src/types/cms.ts` 补齐类型，并在 `src/lib/cms.ts` 确认查询 `depth` 足够解析嵌套关联（如 `getSeriesBySlug`、`getEntryBySlug` 均使用 `depth: 2`）。
2. 在 `src/components/reader/BiRendererClient.tsx` 接入渲染分支（首屏 SSR 切片 `INITIAL_SSR_BLOCKS = 12` 以控制 Cloudflare Workers CPU）；Shiki 高亮（`CodeBlockView`）与 KaTeX/富 Markdown（`MathBlockView`、`ClientRichMarkdown`）保持客户端按需懒加载。
3. 涉及双语展开的组件遵循：
   - 支持四态双语模式（`zh` / `en` / `zh-en` / `en-zh`），单语模式下仅通过**点击左侧栏语言图标**切换展开（`BiHeadingView` 与 `BiParagraphView` 统一置于左槽位，并支持小节钉住），使用 `grid transition-[grid-template-rows,opacity] duration-200 ease-out` 实现无跳动过渡；
   - 切换全局双语模式时自动重置局部 `expanded` 状态，并由 `BiRendererClient` 监听 `BEFORE_BILINGUAL_MODE_CHANGE_EVENT` 维持当前阅读锚点位置。
4. 行内 Markdown 统一复用 `InlineMarkdown`（简单文本走零依赖纯 React 快速路径，含公式/列表/表格等复杂内容自动懒加载 `ClientRichMarkdown`）；卡片摘要与目录 `tldr` 统一经 `stripInlineMarkdown` 清理反引号等语法。
5. **React 19 `dangerouslySetInnerHTML` 规范**：任何使用 `dangerouslySetInnerHTML` 的组件（如 `CodeBlockView`、`MathBlockView`、`PinnedReferenceList`）必须通过 `useMemo` 缓存 `{ __html }` 对象，禁止内联对象字面量，防止重渲染重置 DOM 清空用户划选状态。

### 2. 维护划线笔记、钉住对照与返回跳转

1. **四色矿物色与私有底纹**（`src/lib/annotations.ts` + `src/app/globals.css`）：
   - 四色为低饱和矿物色：`琥珀 #D9A441` / `鼠尾草 #6B9E7D` / `柔雾蓝 #5D8FBF` / `浅玫瑰 #C97A87`；状态圆点与操作成功反馈同步使用矿物绿（`#4D8260` / `#6B9E7D` / `#78AE8B`）。
   - 私有划线正文（`.lib-ann-rect--private`）、选色圆点（`PRIVATE_DOT_STRIPE_STYLE`）与侧栏竖条（`PRIVATE_BAR_STRIPE_STYLE`）统一使用 `1.75px` 细斜纹 + 低透明底色；私有选色圆点内的对号与加载图标使用 `text-foreground drop-shadow-[0_0_2px_hsl(var(--card))]`（不加外环）。
   - 新建批注时通过 `AnnotationProvider` 的 `draftHighlight` 在正文渲染实时预览高亮，防止文本框聚焦导致选区消失；支持 `⌘/Ctrl + Enter` 提交。
2. `PinnedBlocksProvider` 将高频变化的 `selectionPinActive` 隔离在独立的 `SelectionPinActiveContext`（`useSelectionPinActive`），避免划选文字触发正文区块重渲染；`BiRendererClient` 仅依赖稳定的 `registerBlockCatalog`。
3. 弹层交互保持克制统一：划线工具条、划选钉住、单条笔记弹层在桌面端不显示 `×`（点外部 / `Esc` / 滚出视口即关），仅移动端保留 `×`；移动端笔记抽屉使用 `useIsomorphicLayoutEffect` 锁定/恢复 `body.style.overflow`，避免关闭后立即滚动定位失效。
4. 右侧栏 `AnnotationList` 使用 `toInlineNotePreview` + `InlineMarkdown`（`inline`）配合 `line-clamp-3` 渲染轻量预览（保留行内公式、代码与加粗），点击带批注条目在平滑滚动稳定后自动打开原文旁 `HighlightPopover`（滚动渐变遮罩使用 `from-card`，匹配实色弹层底）。
5. 站内大幅跳转（目录、钉住、笔记、回到顶部）统一在滚动前派发 `lib:record-jump-origin`（位移 `≥ 240px`），由 `PinnedBlocksProvider` 显示底部「返回刚才位置」浮条（`Alt + ←`）。

### 3. 调整顶部栏、侧栏、阅读布局与移动端体验

1. **阅读页粘性侧栏与防抖**：独立文章页及章节页容器用 `pt-6`，粘性侧栏对齐 `sticky top-[85px] max-h-[calc(100vh-6.75rem)]`，并加 `will-change-transform [backface-visibility:hidden] [transform:translate3d(0,0,0)]` 消除滚动微抖；侧栏内任何全屏灯箱（如 `PinnedFigurePreview`）必须 `createPortal(..., document.body)` 避免受 `transform` 影响。专题详情页（`py-10`）仍使用 `sticky top-[100px] max-h-[calc(100vh-7.5rem)]`，父容器保持 `h-full`。
2. **移动端阅读栏与抽屉**：
   - `MobileReaderDock` 收敛为单根居中 `rounded-xl` 浮尺，内嵌钉住计数（`| 📌 N`）与滚动 `> 400px` 出现的 `↑` 回到顶部按钮，并在挂载时标记 `html[data-mobile-dock="true"]` 于 `< 1024px` 隐藏独立右下角 `BackToTop`；
   - 顶部展开的移动端钉住面板适配 `pt-[env(safe-area-inset-top)]`，采用全宽三段结构（`bg-card` 顶栏 + `bg-background/85` 滚动托盘（内边距在滚动容器自身避免切边）+ `border-t bg-card` 拖动手柄）；
   - 移动端底部抽屉（视图/目录/章节/笔记）统一遮罩 `bg-black/35`，不放无跟手拖拽的假把手横条；
   - 专题/文章/术语页学科筛选 Tab 栏在窄屏下采用单行横向滚动（`.lib-no-scrollbar flex-nowrap overflow-x-auto`）+ `after:` 底部贴边指示线；触屏操作项（如「继续阅读」移除钮、钉住卡片操作钮）在移动端保持可见度而非纯 hover 显隐。
3. **层级约定**：弹窗 / 灯箱 / 抽屉使用 `z-50`，顶栏与移动端底部阅读栏 `z-40`，右下角回到顶部与返回跳转浮条 `z-30`。

### 4. 调整前置知识、搜索与术语联动

1. `PrerequisiteChip` 严格按 `linkType` 解析：`reference` 解析站内文章/章节/专题/术语并显示 `→`；`custom` 读取 `url`（外链显示 `↗`）；`none` 或缺失链接点击调用 `openGlobalSearch(label)`，按住修饰键或中键打开 `/glossary?q=...`。
2. `src/app/api/search/route.ts` 代理至主站 CMS `/api/lib/search`（`searchLibCms`），本地仅负责结果归一化、类型标签与兜底推荐；修改搜索 UI 时同步检查 `CommandSearch.tsx` 的统一键盘导航（含 `recentHistory`）、移动端 `pt-4 sm:pt-[11vh]` + `max-h-[min(60dvh,420px)]` 软键盘适配与无结果兜底。

### 5. 修改文案、微标签与主题

1. 栏目名称严格保持 `专题 / 文章 / 学科 / 术语`，学科名称严格保持 `计算机 / 人工智能 / 图形学 / 数学 / 物理`。
2. 读者向文案统一：私有笔记称「私有」（不写「私密」）、阅读时长用「分钟」、不译术语用「保留原文」、空态不暴露 CMS/后台词；页脚采用双层版权页结构（衬线品牌 + 分组导航 / 声明 + `RSS 订阅`）。
3. `Source`、`AI Brief`、代码块语言名统一使用 `.lib-meta-tag`；不要对中文文本叠加 `font-mono` 与宽 `tracking`。
4. 改动主题逻辑时同步维护 `src/components/layout/ThemeProvider.tsx` 与 `src/app/layout.tsx` 中的 `themeInitScript`，确保三态（`system / light / dark`）无首屏闪烁。
5. 方向图标遵循全站语义约定（`lucide-react`）：
   - 站内跨处跳转/引用定位统一用 `ArrowRight`（前置知识站内链接、定位原文、跨章定位、跳至术语页）；
   - 站外链接统一用 `ArrowUpRight`（原著溯源、维基百科/Google 延伸检索、外链前置知识），禁止把 `ArrowUpRight` 用在站内路由上；
   - 展开折叠、翻页/上下章、返回上级、查看全部与进入阅读引导统一用 `ChevronLeft` / `ChevronRight` / `ChevronDown`。

## 验证清单

1. **修复前先补回归测试**：处理 Markdown 解析、富媒体（图片/视频/音频/iframe）、表格、公式或链接渲染缺陷时，先在 `tests/*.test.ts` 添加复现用例再动手修复，避免后续更新回退已修复问题。
2. 运行单元测试与类型检查：
   ```bash
   pnpm test
   pnpm typecheck
   ```
3. 必要时运行完整构建或 Cloudflare Workers 打包验证：
   ```bash
   pnpm build
   pnpm cf:build
   ```
4. 确认浅色与深色模式、中文与双语视图、桌面与移动端布局（含 375px 窄屏与安全区）均无遮挡、弯角线或错位。
