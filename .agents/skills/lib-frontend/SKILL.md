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

- `src/app/` — App Router 页面与 API 路由（`/series`、`/articles`、`/topics`、`/glossary`、`/api/search`、`/api/revalidate`）
- `src/components/reader/` — 阅读器核心组件（`BiRenderer`、`BiParagraphView`、`BiHeadingView`、`BiCalloutView`、`AiSummaryCard`、`SourceMetaCard`、`PrerequisiteChip`、`CodeBlockView`、`FigureBlockView`、`TableOfContents`、`SeriesSidebar`、`SeriesChapterShell`）
- `src/components/layout/` — 全局框架（`SiteHeader`、`SiteFooter`、`ThemeProvider`、`BackToTop`）
- `src/components/search/` — 全局双语搜索弹窗（`CommandSearch`，导出 `openGlobalSearch`）
- `src/lib/` — 数据与渲染工具（`cms.ts`、`domains.ts`、`markdown.ts`、`shiki.ts`、`katex.ts`、`utils.ts`）
- `src/types/cms.ts` — Payload CMS 文档与区块类型定义

## 常见改动流程

### 1. 修改或新增阅读器区块

1. 若 CMS 新增区块或字段，先在 `src/types/cms.ts` 补齐类型，并在 `src/lib/cms.ts` 确认查询 `depth` 足够解析嵌套关联（如 `getSeriesBySlug`、`getEntryBySlug` 均使用 `depth: 2`）。
2. 在 `src/components/reader/BiRenderer.tsx` 接入渲染分支；若需服务端预处理（如 Shiki 高亮、KaTeX 渲染），保持在服务端完成。
3. 涉及双语展开的组件遵循：
   - 中文模式下仅通过**点击 `EN`** 切换展开，使用 `grid transition-[grid-template-rows,opacity] duration-200 ease-out` 实现无跳动过渡；
   - 切换至 `interlinear` 模式时自动重置局部 `expanded` 状态。
4. 行内 Markdown 统一复用 `InlineMarkdown`（已内置 CJK 强调修复、KaTeX、GFM 与统一的行内代码/链接样式）。

### 2. 调整顶部栏、侧栏或阅读布局

1. 保持阅读列宽与栏间距协调：独立文章页及收起左目录后的章节页采用 `xl:grid-cols-[minmax(0,760px)_240px] xl:gap-16`（或 `220px` 右栏）。
2. 桌面端粘性侧栏保持 `sticky top-[100px] max-h-[calc(100vh-7.5rem)]`（对齐 `60px` 顶栏 + `40px` 页面顶部留白），且确保直系外层列容器不塌缩高度（必要时加 `h-full`）。
3. 弹窗 / 灯箱 / 抽屉使用 `z-50`，顶栏 `z-40`，右下角回到顶部按钮 `z-30`。

### 3. 调整前置知识、搜索与术语联动

1. `PrerequisiteChip` 按顺序解析：`linkType === 'none'` 回退搜索；`reference` 解析站内文章/章节/专题/术语并显示 `→`；`url`/`href` 外链显示 `↗`；其余点击调用 `openGlobalSearch(label)`，按住修饰键或中键打开 `/glossary?q=...`。
2. 修改搜索逻辑时同步检查 `src/app/api/search/route.ts` 的分词规则（`extractSearchTokens`）与打分函数，以及 `CommandSearch.tsx` 的无结果兜底与底部延伸检索。

### 4. 修改文案、微标签与主题

1. 栏目名称严格保持 `专题 / 文章 / 学科 / 术语`，学科名称严格保持 `计算机 / 人工智能 / 图形学 / 数学 / 物理`。
2. `Source`、`AI Brief`、代码块语言名统一使用 `.lib-meta-tag`；不要对中文文本叠加 `font-mono` 与宽 `tracking`。
3. 改动主题逻辑时同步维护 `src/components/layout/ThemeProvider.tsx` 与 `src/app/layout.tsx` 中的 `themeInitScript`，确保三态（`system / light / dark`）无首屏闪烁。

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
