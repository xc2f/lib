# Lib 文库 — Agent 协作规范

本仓库是跨学科双语技术文库前端（Next.js 15 App Router + Tailwind CSS 3 + Cloudflare Workers via `@opennextjs/cloudflare`），数据来源于主站 Payload CMS。

## 命名与文案规范

- **四大一级栏目统一为两字实词**：`专题`（`/series`） / `文章`（`/articles`） / `学科`（`/topics`） / `术语`（`/glossary`）。不要回退到「专题系列」「深度长文」「学科领域」「术语库」。
- **五大一级学科全站统一名称**（定义于 `src/lib/domains.ts`）：`计算机`、`人工智能`、`图形学`、`数学`、`物理`。`label` 与 `shortLabel` 保持一致。
- **提示框标题**（`src/components/reader/BiCalloutView.tsx`）：`note` → `提示`，`warning` → `注意`，`translator` → `译者按`。
- **页脚声明**：仅说明译文由 AI 辅助翻译（导读卡片内已自带 AI 提示），且不限定原语种为英文。
- **全站读者向文案一致**：私有可见性统一称「私有」（不混用「私密」）；阅读时长统一用「分钟」；不译术语标签统一用「保留原文」；空状态与面向读者的提示中禁止出现 CMS / 后台 / 录入等内部术语。

## 设计与交互约束

- **精装纸墨学术感**：
  - 浅色模式为暖纸底（`--background: 40 24% 96.4%`）+ 象牙白卡面（`--card: 40 33% 99.4%`）+ 暖灰发丝边框（`--border: 34 12% 89%`）+ 牛津靛主色（`--primary: 222 58% 36%`）；深色模式为深炭灰底（`--background: 230 9% 8%`）+ 抬升卡面（`--card: 230 8% 11.4%`）+ 克制边框（`--border: 230 8% 17.5%`）。
  - 表面层级统一使用 `src/app/globals.css` 中的 `.lib-surface` / `.lib-surface-interactive` / `.lib-surface-recessed` / `.lib-surface-popover` / `.lib-plate`；浮层与弹窗必须使用**实色 `bg-card`**（禁止半透明透字），悬停边框克制在 `hover:border-foreground/15`。
  - 遵循**单框原则**：已有外框的卡片（如钉住浮窗卡）内部不再套多层细边框；`AI 导读` 使用均匀四边 `lib-plate rounded-xl`（不在大圆角上叠粗左竖边，避免收起态边缘弯成括号）。
- **字体排版与链接**：
  - 页面主标题（`.lib-page-title`）、区块标题（`.lib-section-title`）、文章/章节/卡片/翻页标题、`h2` 节标题与 `Lib 文库` 字标使用 `font-serif`（`Newsreader` + `Lib CJK Serif`）；正文与控件保持无衬线（`Inter` + `PingFang SC`）。
  - `Newsreader` 在 `layout.tsx` 中通过 `declarations` 对齐字面比例与行框，`globals.css` 通过 `Lib CJK Serif` 将 `600–900` 映射至 `Songti SC Bold` 等粗体，避免 macOS 宋体在 `font-semibold` 下回退细体；品牌字标 `Lib 文库` 保持同色同粗细，仅对 `文库` 做轻度光学补偿（`relative -top-[0.115em] text-[0.88em]`）。
  - 正文及脚注链接统一使用 `text-primary underline decoration-primary/35 decoration-[1px] underline-offset-[3px]`（悬停 `decoration-primary`）；行内代码链接（`a:has(> code)`）在 `globals.css` 中保持纯行内流（不转块级）且不加边框，常驻 `text-primary` + 轻靛蓝微底色 + 轻下划线（与正文链接语义一致），悬停时仅加深下划线（不变背景色）。
- **圆角、分隔线与微标签**：
  - 全站悬浮控件（移动端底部阅读栏、划选工具条、划选钉住条、框选提示、回到顶部、返回刚才位置）统一采用**小圆角矩形（`rounded-xl` 外框 + `rounded-lg` 内部按钮）**；`rounded-full` 仅用于天然圆形元素（选色点、状态小圆点、进度细条、暗底大图关闭钮）。
  - `divide-y` 容器的直接子元素**禁止**直接加 `rounded-*`（会使分割线两端向下弯折），圆角与 `hover:bg-card/85` 必须放在无圆角外层容器内部；行内分隔点 `·` / `/` 统一使用 `text-muted-foreground/45`，禁止使用 `text-border`。
  - `Source`、`AI Brief`、代码块语言名（如 `TypeScript`、`Python`）统一使用 `.lib-meta-tag` 与自然大小写，禁止全大写拉宽字距；**不要对中文使用 `font-mono` + 宽 `tracking`**。
- **双语展开方式**：`BiParagraphView` / `BiHeadingView` / `BiCalloutView` 采用**纯点击展开**（`grid-rows` 平滑过渡），禁止改回 hover 弹出或文档流硬插导致页面跳动；注意 `overflow-hidden` 内不要对内容加负上边距（会裁切文字或导致动画首帧跳动）。
- **粘性侧栏与防抖对齐**：
  - 列表/专题详情页（容器 `py-10`）：桌面端粘性侧栏使用 `sticky top-[100px] max-h-[calc(100vh-7.5rem)]`，父容器保持 `h-full`。
  - 文章与章节阅读页（容器 `pt-6`）：粘性侧栏统一 `sticky top-[85px] max-h-[calc(100vh-6.75rem)]`，并启用 GPU 合成层（`will-change-transform [backface-visibility:hidden] [transform:translate3d(0,0,0)]`）防止滚动微抖；侧栏内部任何全屏灯箱必须 `createPortal(..., document.body)`。
- **主题切换**：`ThemeProvider` 支持 `system | light | dark` 三态并实时监听 `prefers-color-scheme`，与 `layout.tsx` 同步初始化脚本保持一致。
- **方向图标规范（`lucide-react`）**：
  - `ArrowRight`（向右带尾箭头）：用于**站内跨处跳转 / 引用定位**（前置知识站内链接、定位原文、已钉住跨章节定位、跳至术语页等）；
  - `ArrowUpRight`（右上带尾箭头）：**严格仅用于离开本站的外部链接**（原著溯源外链、维基百科 / Google 延伸检索、外链前置知识等）；
  - `ChevronLeft` / `ChevronRight` / `ChevronDown`（无尾尖括号）：用于**展开折叠、前后翻页/上下章、返回上级、查看全部与进入阅读引导**。
- **笔记色板、弹层与移动端约定**：
  - 划线四色统一为低饱和矿物色（`琥珀 #D9A441` / `鼠尾草 #6B9E7D` / `柔雾蓝 #5D8FBF` / `浅玫瑰 #C97A87`），状态圆点与操作成功反馈同步使用矿物绿（`#4D8260` / `#6B9E7D` / `#78AE8B`）；私有划线正文、选色圆点与侧栏竖条统一采用 `1.75px` 细斜纹 + 低透明底色（私有选色圆点对号用 `text-foreground` + 纸面光晕，不加外环），新建批注时通过 `draftHighlight` 实时保留选区预览高亮。
  - 划线工具条、划选钉住、单条笔记弹层在桌面端通过点击外部 / `Esc` / 滚出视口关闭，不额外放 `×` 按钮（仅移动端显示 `×`）；多条重叠笔记弹层保留顶部 `N 条重叠笔记` 与 `×`。
  - 右侧栏「笔记」列表保持轻量行内格式预览（保留行内 `$公式$`、`` `代码` `` 与加粗，`line-clamp-3`），点击带批注条目在滚动到位后自动打开正文旁的 `HighlightPopover` 查看完整 Markdown。
  - 移动端阅读页底部收敛为单根居中 `rounded-xl` 工具栏（含内嵌钉住计数与滚动后出现的 `↑` 回到顶部），`< 1024px` 隐藏右下角独立 `BackToTop`；底部抽屉不放无跟手拖拽的假把手横条；学科筛选 Tab 栏在窄屏下采用单行横向滚动（`.lib-no-scrollbar`）+ `after:` 底部贴边指示线。
  - 站内大幅跳转（目录、钉住、笔记、回到顶部）统一在滚动前派发 `lib:record-jump-origin`（位移 `≥ 240px`）触发底部「返回刚才位置」浮条（URL 深链首次落地除外）。
- **React 19 `dangerouslySetInnerHTML` 约束**：在 `CodeBlockView`、`MathBlockView`、`PinnedReferenceList` 等组件中使用 `dangerouslySetInnerHTML` 时，必须用 `useMemo` 缓存 `{ __html }` 对象，禁止内联对象字面量，避免上下文更新或重渲染触发 `innerHTML` 重写导致用户选区被清空。

## CMS 数据与缓存约定

- CMS 类型定义集中在 `src/types/cms.ts`，查询封装在 `src/lib/cms.ts`。
- `prerequisites` 支持 Payload 三种链接模式：`linkType: 'reference' | 'custom' | 'none'`，关联文档位于 `reference: { relationTo, value }`；`getSeriesBySlug` 与 `getEntryBySlug` 需保持 `depth: 2` 以解析章节所属专题 `series.slug`。
- 搜索接口 `src/app/api/search/route.ts` 代理至主站 CMS `/api/lib/search`（`searchLibCms`）；全局搜索弹窗可通过 `src/components/search/events.ts` 导出的 `openGlobalSearch(query)` 触发。
- **订阅源与文章来源映射同步**：每次在 `www/src/components/LibSourceActions/index.tsx`（`PRESET_GROUPS`）新增或调整订阅源预设时，必须同步更新本仓库 `src/lib/sources.ts`（`SOURCE_PLATFORM_RULES` 与 `GITHUB_ORG_TO_PLATFORM_KEY`）并补充 `tests/sources.test.ts` 校验（已从预设精简的站点可保留在「其他常见大平台」以兼容既有文章）。

## 检查导入 / 检查翻译规范

当用户要求「检查导入」或「检查翻译」时，必须核查 **`lib.xc2f.com` 的实际渲染效果**（使用浏览器或渲染后 DOM/HTML 与视觉状态核查，不能只看纯文本或 Markdown 接口）：

- **检查导入**：同时结合**原文来源页面**与线上渲染页逐项对比，核查正文边界与头尾噪声、重复/错位标题、空白或零宽字符段落、行内/块级公式（有无内部占位标签泄漏、定界符错配或 KaTeX 渲染报错）、图片/SVG/音视频/iframe 加载与镜像、代码块语言与高亮、表格、脚注与内外链完整性。
- **检查翻译**：直接核查 `lib.xc2f.com` 线上实际渲染的中英双语页面（页面已自带英文源块与译文对照，无需再访问原网站），核查漏译/误译、双语块对齐、术语一致性、译文是否破坏 Markdown/公式/代码/链接/脚注语法，以及前端实际排版与交互渲染是否正常。
- 发现缺陷时，按对应仓库规范先补可复现的回归测试再修复，并给出针对核查范围与渲染结果的结论。

## 回归测试与验证命令

- **修复前先补回归测试**：修复 Markdown 解析、富媒体（图片/视频/音频/iframe）、表格、公式、链接或数据转换等渲染缺陷前，务必先在 `tests/*.test.ts` 中添加可复现该问题的测试用例（必要时将纯逻辑抽离至 `src/lib/` 以便直测），再实施修复并运行 `pnpm test` 确认全部通过，避免后续改动导致已修复问题回退。
- 修改 TypeScript/TSX 后务必运行 `pnpm test` 与 `pnpm typecheck` 确认零报错。
- 涉及构建或 Workers 适配改动时运行 `pnpm cf:build` 验证打包产物。
- 注意：项目未初始化 ESLint 交互配置，不要无交互运行 `pnpm lint`（会卡在配置提示）。
