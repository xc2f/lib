# Lib 文库 — Agent 协作规范

本仓库是跨学科双语技术文库前端（Next.js 15 App Router + Tailwind CSS 3 + Cloudflare Workers via `@opennextjs/cloudflare`），数据来源于主站 Payload CMS。

## 命名与文案规范

- **四大一级栏目统一为两字实词**：`专题`（`/series`） / `文章`（`/articles`） / `学科`（`/topics`） / `术语`（`/glossary`）。不要回退到「专题系列」「深度长文」「学科领域」「术语库」。
- **五大一级学科全站统一名称**（定义于 `src/lib/domains.ts`）：`计算机`、`人工智能`、`图形学`、`数学`、`物理`。`label` 与 `shortLabel` 保持一致。
- **提示框标题**（`src/components/reader/BiCalloutView.tsx`）：`note` → `提示`，`warning` → `注意`，`translator` → `译者按`。
- **页脚声明**：仅说明译文由 AI 辅助翻译（导读卡片内已自带 AI 提示），且不限定原语种为英文。

## 设计与交互约束

- **极简学术编辑感**：暖纸白浅色底（`--background: 40 25% 98.5%`）+ 深炭灰深色底；克制使用阴影和装饰，避免厚重边框、花哨渐变和冗余图标框。
- **元信息微标签**：`Source`、`AI Brief`、代码块语言名（如 `TypeScript`、`Python`）统一使用 `src/app/globals.css` 中的 `.lib-meta-tag` 与自然大小写，禁止全大写拉宽字距。
- **不要对中文使用 `font-mono` + 宽 `tracking`**。
- **双语展开方式**：`BiParagraphView` / `BiHeadingView` / `BiCalloutView` 采用**纯点击展开**（`grid-rows` 平滑过渡），禁止改回 hover 弹出或文档流硬插导致页面跳动；注意 `overflow-hidden` 内不要对内容加负上边距（会裁切文字或导致动画首帧跳动）。
- **粘性侧栏对齐**：顶栏高 `60px`，页面容器 `py-10`（`40px`），桌面端粘性侧栏统一使用 `sticky top-[100px] max-h-[calc(100vh-7.5rem)]`，且父容器需保持 `h-full` 确保 sticky 生效。
- **主题切换**：`ThemeProvider` 支持 `system | light | dark` 三态并实时监听 `prefers-color-scheme`，与 `layout.tsx` 同步初始化脚本保持一致。

## CMS 数据与缓存约定

- CMS 类型定义集中在 `src/types/cms.ts`，查询封装在 `src/lib/cms.ts`。
- `prerequisites` 支持 Payload 三种链接模式：`linkType: 'reference' | 'custom' | 'none'`，关联文档位于 `reference: { relationTo, value }`；`getSeriesBySlug` 与 `getEntryBySlug` 需保持 `depth: 2` 以解析章节所属专题 `series.slug`。
- 搜索接口 `src/app/api/search/route.ts` 内置中英文分词与相关性打分；全局搜索弹窗可通过 `openGlobalSearch(query)` 触发。

## 验证命令

- 修改 TypeScript/TSX 后务必运行 `pnpm typecheck` 确认零报错。
- 涉及构建或 Workers 适配改动时运行 `pnpm cf:build` 验证打包产物。
- 注意：项目未初始化 ESLint 交互配置，不要无交互运行 `pnpm lint`（会卡在配置提示）。
