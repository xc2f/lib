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
- **方向图标规范（`lucide-react`）**：
  - `ArrowRight`（向右带尾箭头）：用于**站内跨处跳转 / 引用定位**（前置知识站内链接、定位原文、已钉住跨章节定位、跳至术语页等）；
  - `ArrowUpRight`（右上带尾箭头）：**严格仅用于离开本站的外部链接**（原著溯源外链、维基百科 / Google 延伸检索、外链前置知识等）；
  - `ChevronLeft` / `ChevronRight` / `ChevronDown`（无尾尖括号）：用于**展开折叠、前后翻页/上下章、返回上级、查看全部与进入阅读引导**。
- **弹层与笔记/钉住交互约定**：
  - 划线工具条、划选钉住、单条笔记弹层在桌面端通过点击外部 / `Esc` / 滚出视口关闭，不额外放 `×` 按钮（仅移动端显示 `×`）；多条重叠笔记弹层保留顶部 `N 条重叠笔记` 与 `×`；
  - 右侧栏「笔记」列表保持轻量行内格式预览（保留行内 `$公式$`、`` `代码` `` 与加粗，`line-clamp-3`），点击带批注条目在滚动到位后自动打开正文旁的 `HighlightPopover` 查看完整 Markdown；
  - 站内大幅跳转（目录、钉住、笔记、回到顶部）统一在滚动前派发 `lib:record-jump-origin`（位移 `≥ 240px`）触发底部「返回刚才位置」胶囊（URL 深链首次落地除外）。
- **React 19 `dangerouslySetInnerHTML` 约束**：在 `CodeBlockView`、`MathBlockView`、`PinnedReferenceList` 等组件中使用 `dangerouslySetInnerHTML` 时，必须用 `useMemo` 缓存 `{ __html }` 对象，禁止内联对象字面量，避免上下文更新或重渲染触发 `innerHTML` 重写导致用户选区被清空。

## CMS 数据与缓存约定

- CMS 类型定义集中在 `src/types/cms.ts`，查询封装在 `src/lib/cms.ts`。
- `prerequisites` 支持 Payload 三种链接模式：`linkType: 'reference' | 'custom' | 'none'`，关联文档位于 `reference: { relationTo, value }`；`getSeriesBySlug` 与 `getEntryBySlug` 需保持 `depth: 2` 以解析章节所属专题 `series.slug`。
- 搜索接口 `src/app/api/search/route.ts` 内置中英文分词与相关性打分；全局搜索弹窗可通过 `openGlobalSearch(query)` 触发。

## 验证命令

- 修改 TypeScript/TSX 后务必运行 `pnpm typecheck` 确认零报错。
- 涉及构建或 Workers 适配改动时运行 `pnpm cf:build` 验证打包产物。
- 注意：项目未初始化 ESLint 交互配置，不要无交互运行 `pnpm lint`（会卡在配置提示）。
