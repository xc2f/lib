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

- `src/app/` — App Router 页面与 API 路由（`/series`、`/articles`、`/topics`、`/glossary`、`/api/search`、`/api/revalidate`、`/api/annotations/*`、`/api/markdown`、`/api/health`）
- `src/components/reader/` — 阅读器核心组件：
  - 正文渲染：`BiRenderer`、`BiRendererClient`、`BiParagraphView`、`BiHeadingView`、`BiCalloutView`、`CodeBlockView`、`MathBlockView`、`FigureBlockView`、`InlineMarkdown`、`ClientRichMarkdown`、`FootnoteAnchor`
  - 导读与元信息：`AiSummaryCard`、`SourceMetaCard`、`PrerequisiteChip`
  - 划线笔记：`AnnotationProvider`、`AnnotationLayer`、`AnnotationList`
  - 钉住对照：`PinnedBlocksProvider`、`PinnedReferenceList`、`PinnedReferenceOverlays`、`PinnedStorageManagerModal`
  - 术语与导航：`GlossaryHighlightLayer`、`ReaderSidebarPanel`、`TableOfContents`、`SeriesSidebar`、`SeriesChapterShell`、`SeriesDirectoryWorkspace`、`SeriesReadingProgress`、`MobileReaderDock`
- `src/components/layout/` — 全局框架（`SiteHeader`、`SiteFooter`、`ThemeProvider`、`BackToTop`）
- `src/components/search/` — 全局双语搜索弹窗（`CommandSearch`，导出 `openGlobalSearch`）
- `src/lib/` — 数据与渲染工具（`cms.ts`、`domains.ts`、`markdown.ts`、`shiki.ts`、`katex.ts`、`annotations.ts`、`annotation-auth.ts`、`pinned-storage.ts`、`glossaryHighlight.ts`、`footnotes.ts`、`internalLinks.ts`、`reading-progress.ts`、`renderMarkdown.ts`、`utils.ts`）
- `src/types/cms.ts` — Payload CMS 文档与区块类型定义

## 常见改动流程

### 1. 修改或新增阅读器区块

1. 若 CMS 新增区块或字段，先在 `src/types/cms.ts` 补齐类型，并在 `src/lib/cms.ts` 确认查询 `depth` 足够解析嵌套关联（如 `getSeriesBySlug`、`getEntryBySlug` 均使用 `depth: 2`）。
2. 在 `src/components/reader/BiRendererClient.tsx` 接入渲染分支（首屏 SSR 切片 `INITIAL_SSR_BLOCKS = 12` 以控制 Cloudflare Workers CPU）；Shiki 高亮（`CodeBlockView`）与 KaTeX/富 Markdown（`MathBlockView`、`ClientRichMarkdown`）保持客户端按需懒加载。
3. 涉及双语展开的组件遵循：
   - 支持四态双语模式（`zh` / `en` / `zh-en` / `en-zh`），单语模式下仅通过**点击语言徽章**切换展开，使用 `grid transition-[grid-template-rows,opacity] duration-200 ease-out` 实现无跳动过渡；
   - 切换全局双语模式时自动重置局部 `expanded` 状态，并由 `BiRendererClient` 监听 `BEFORE_BILINGUAL_MODE_CHANGE_EVENT` 维持当前阅读锚点位置。
4. 行内 Markdown 统一复用 `InlineMarkdown`（简单文本走零依赖纯 React 快速路径，含公式/列表/表格等复杂内容自动懒加载 `ClientRichMarkdown`）。
5. **React 19 `dangerouslySetInnerHTML` 规范**：任何使用 `dangerouslySetInnerHTML` 的组件（如 `CodeBlockView`、`MathBlockView`、`PinnedReferenceList`）必须通过 `useMemo` 缓存 `{ __html }` 对象，禁止内联对象字面量，防止重渲染重置 DOM 清空用户划选状态。

### 2. 维护划线笔记、钉住对照与返回跳转

1. `PinnedBlocksProvider` 将高频变化的 `selectionPinActive` 隔离在独立的 `SelectionPinActiveContext`（`useSelectionPinActive`），避免划选文字触发正文区块重渲染；`BiRendererClient` 仅依赖稳定的 `registerBlockCatalog`。
2. 弹层交互保持克制统一：划线工具条、划选钉住、单条笔记弹层在桌面端不显示 `×`（点外部 / `Esc` / 滚出视口即关），仅移动端保留 `×`；移动端笔记抽屉使用 `useIsomorphicLayoutEffect` 锁定/恢复 `body.style.overflow`，避免关闭后立即滚动定位失效。
3. 右侧栏 `AnnotationList` 使用 `toInlineNotePreview` + `InlineMarkdown`（`inline`）配合 `line-clamp-3` 渲染轻量预览（保留行内公式、代码与加粗），点击带批注条目在平滑滚动稳定后自动打开原文旁 `HighlightPopover`。
4. 站内大幅跳转（目录、钉住、笔记、回到顶部）统一在滚动前派发 `lib:record-jump-origin`（位移 `≥ 240px`），由 `PinnedBlocksProvider` 显示底部「返回刚才位置」胶囊（`Alt + ←`）。

### 3. 调整顶部栏、侧栏或阅读布局

1. 保持阅读列宽与栏间距协调：独立文章页及收起左目录后的章节页采用 `xl:grid-cols-[minmax(0,760px)_240px] xl:gap-16`（或 `220px` 右栏）。
2. 桌面端粘性侧栏保持 `sticky top-[100px] max-h-[calc(100vh-7.5rem)]`（对齐 `60px` 顶栏 + `40px` 页面顶部留白），且确保直系外层列容器不塌缩高度（必要时加 `h-full`）。
3. 弹窗 / 灯箱 / 抽屉使用 `z-50`，顶栏 `z-40`，右下角回到顶部按钮 `z-30`。

### 4. 调整前置知识、搜索与术语联动

1. `PrerequisiteChip` 按顺序解析：`linkType === 'none'` 回退搜索；`reference` 解析站内文章/章节/专题/术语并显示 `→`；`url`/`href` 外链显示 `↗`；其余点击调用 `openGlobalSearch(label)`，按住修饰键或中键打开 `/glossary?q=...`。
2. 修改搜索逻辑时同步检查 `src/app/api/search/route.ts` 的分词规则（`extractSearchTokens`）与打分函数，以及 `CommandSearch.tsx` 的无结果兜底与底部延伸检索。

### 5. 修改文案、微标签与主题

1. 栏目名称严格保持 `专题 / 文章 / 学科 / 术语`，学科名称严格保持 `计算机 / 人工智能 / 图形学 / 数学 / 物理`。
2. `Source`、`AI Brief`、代码块语言名统一使用 `.lib-meta-tag`；不要对中文文本叠加 `font-mono` 与宽 `tracking`。
3. 改动主题逻辑时同步维护 `src/components/layout/ThemeProvider.tsx` 与 `src/app/layout.tsx` 中的 `themeInitScript`，确保三态（`system / light / dark`）无首屏闪烁。
4. 方向图标遵循全站语义约定（`lucide-react`）：
   - 站内跨处跳转/引用定位统一用 `ArrowRight`（前置知识站内链接、定位原文、跨章定位、跳至术语页）；
   - 站外链接统一用 `ArrowUpRight`（原著溯源、维基百科/Google 延伸检索、外链前置知识），禁止把 `ArrowUpRight` 用在站内路由上；
   - 展开折叠、翻页/上下章、返回上级、查看全部与进入阅读引导统一用 `ChevronLeft` / `ChevronRight` / `ChevronDown`。

## 验证清单

1. 运行类型检查：
   ```bash
   pnpm typecheck
   ```
2. 如有必要验证 Cloudflare Workers 打包：
   ```bash
   pnpm cf:build
   ```
3. 确认浅色与深色模式、中文与双语视图、桌面与移动端布局均无遮挡或错位。
