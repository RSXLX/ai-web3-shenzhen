# KMarket 前端 UI/UX 重构方案

## 背景与目标
- 统一视觉语言与交互规范，降低认知负担与组件实现成本。
- 提升可访问性、响应式适配与性能表现，优化移动端体验。
- 形成工程化的设计系统与组件库，保证多团队协作的一致性与可维护性。

## 现状评估（依据代码与依赖）
- 样式与 UI 基座：TailwindCSS + Radix 组合，自研 shadcn 风格组件（`components/ui/*`），部分场景使用 Ant Design（后台与钱包）。
  - Tailwind：`KM-main/fronted/tailwind.config.js`、`KM-main/fronted/app/globals.css`、`darkMode: ['class']` 与 CSS 变量主题。
  - Radix：`@radix-ui/react-*` 作为无样式组件基座；`class-variance-authority` 用于变体管理。
  - Ant Design：`ConfigProvider` 暗色算法，钱包连接与后台表格/表单等。
- 全局布局与导航：`app/layout.tsx` 注入 Provider 与顶栏；`ResponsiveLayout` 组织 `TopBar`、`Sidebar` 与内容区。
  - 参考：<mcfile name="layout.tsx" path="KM-main/fronted/app/layout.tsx"></mcfile> <mcfile name="ResponsiveLayout.tsx" path="KM-main/fronted/components/layout/ResponsiveLayout.tsx"></mcfile> <mcfile name="TopBar.tsx" path="KM-main/fronted/components/layout/TopBar.tsx"></mcfile> <mcfile name="Sidebar.tsx" path="KM-main/fronted/components/layout/Sidebar.tsx"></mcfile>
- 主题：固定暗色，CSS 变量驱动；无动态主题切换（如 `next-themes`）。
- 数据密集页：账户仓位、后台市场与用户页、体育实时页使用表格/列表，暂缺通用虚拟化与骨架加载策略。

## 设计系统（Design System）
- 设计令牌（CSS Variables + Tailwind + AntD Token Bridge）
  - 基础色板：`--background`、`--foreground`、`--primary`、`--secondary`、`--muted`、`--accent`、`--destructive`、`--border`、`--input`、`--ring`。
  - 尺寸与圆角：`--radius`、`--space-xxs`…`--space-xl`；阴影层级：`--shadow-sm/md/lg/xl`。
  - Tailwind 绑定：在 `tailwind.config.js` 使用 `theme.extend.colors.{primary,...} = hsl(var(--primary))`；半径与阴影使用 `borderRadius` 与 `boxShadow` 扩展。
  - AntD 映射：`ConfigProvider` 的 `theme.token` 与 `theme.algorithm` 同步 `colorPrimary`、`borderRadius`、`colorBgBase`、`colorTextBase`，确保两套 UI 的一致外观。
- 色彩与对比度
  - 暗色为主、亮色为辅；保证对比度 ≥ 4.5:1；红/绿语义色在暗色下做可达性增强（加深或加亮变体）。
- 字体与排版
  - 基线网格：`4px` 递增；正文 `14–16px`，标题层级 `h1–h6` 统一字重与行高；数字信息采用等宽变体以利可读性。
- 间距与布局
  - 栅格系统：12 列桌面布局，移动端 1–4 列；内容区最大宽度 `1200–1440px`，可编排双栏（主内容 + 侧栏）。
- 动效与微交互  
  - 统一动效时长与曲线：`200–300ms`，`ease-out`；进入/退出与状态变化使用 `tailwindcss-animate` 定义的关键帧类。

## 组件库策略
- 基座选择：保留 Radix + Tailwind + `class-variance-authority (cva)` 的自研组件体系，逐步覆盖到后台（减少 AntD 侵入）。
- AntD 互操作：后台表格/复杂表单仍可使用 AntD，但通过 Token Bridge 保持视觉一致；逐步以自研组件替代小型 UI。
- 统一规范
  - 命名：`components/ui/*` 组件按语义分类（`Button/Input/Select/Dialog/Sheet/Tabs/Table/Toast`）。
  - 变体：使用 `cva` 管理 `size/variant/state`；将语义状态（`success/warn/error/info`）与主题 Token 对齐。
  - 可访问性：优先使用 Radix 提供的 `Dialog/Toast/DropdownMenu/Select`，内置 ARIA 与焦点管理。
- 组件优先级清单
  - 基础：`Button`、`Input`、`Select`、`Checkbox`、`Radio`、`Switch`、`Badge`、`Tag`、`Tooltip`。
  - 布局：`TopBar`、`Sidebar`、`Breadcrumbs`、`Tabs`、`Drawer/Sheet`、`Modal/Dialog`。
  - 数据：`Table`（可虚拟化）、`List`、`Card`、`Skeleton`、`Pagination`、`Empty`、`StatusBar`。
  - 反馈：`Toast/Notification`、`Confirm`、`Result`、`Progress`、`LoadingOverlay`。

## 信息架构与导航
- 全局导航
  - 顶栏固定：左侧品牌/入口，中部全局搜索，右侧通知、签到、语言切换、个人空间、钱包。
  - 侧边栏：桌面端常驻，按产品域分组（市场、体育、我的、奖励、管理）；移动端使用 `Sheet` 抽屉。
- 页面模板
  - 标题区 + 操作区（主要 CTA）+ 内容区（列表/卡片/图表）+ 侧栏（状态/过滤器/投注单）。
  - 列表模板统一过滤器、排序、分页位置与语义。
- 移动端导航
  - 底部 Tab（首页/市场/体育/我的），重要操作（投注单）使用悬浮 CTA；抽屉包含次要导航。

## 页面级重构蓝图
- 首页
  - 信息入口简化：主横幅、热门市场、赛事快捷、近期奖励；沉浸卡片与清晰 CTA。
  - 参考容器：<mcfile name="MainContent.tsx" path="KM-main/fronted/components/layout/MainContent.tsx"></mcfile>
- 市场列表
  - 统一卡片密度与信息层次：赔率、状态、成交量、截止时间；支持排序与过滤；骨架 + 空态。
  - 列表虚拟化（≥100 条）与批量刷新节流；SSE 更新以细粒度组件局部重渲染。
- 市场详情与投注单
  - 详情信息分块：盘口/盘口说明/走势/成交明细；投注单固定侧栏，移动端悬浮抽屉。
  - 错误与风控提示统一；未授权引导登录/连接钱包；下单流程可视化进度。
- 我的账户（仓位/订单/钱包）
  - 表格统一密度与可读性；行内状态与操作；导出与筛选工具。
  - 钱包区块：余额、授权提示与只读模式回退。
  - 参考页面：<mcfile name="page.tsx" path="KM-main/fronted/app/account/positions/page.tsx"></mcfile>
- 奖励与签到
  - 明确可领取状态、领取进度与历史记录；添加引导卡片与失败重试逻辑；统一空态与错误态。
- 管理后台
  - 信息架构按域分组（市场、用户、订单、奖励、风控）；统一表格工具栏、批量操作与结果反馈。
  - 逐步减少 AntD 与自研组件混用导致的视觉差，优先通过 Token Bridge 保持一致。
- 体育实时页 / SSE
  - 事件驱动 UI：比分、赔率、事件流时间线；断线重连与退避策略的状态提示；性能优化与去抖节流。
  - 参考：<mcfile name="liveClient.ts" path="KM-main/fronted/lib/sports/liveClient.ts"></mcfile> <mcfile name="mapper.ts" path="KM-main/fronted/lib/sports/mapper.ts"></mcfile>

## 交互与反馈规范
- 状态层级：`loading`（骨架/占位）→ `idle` → `empty` → `error`（结构化）→ `success`。
- 通知：轻量 `Toast`（非阻塞）与 `Modal`（阻塞确认）；错误信息采用结构化 `code + message + action`，包含重试与指引。
- 表单：实时校验、内联反馈、提交态显式；关键操作二次确认与撤销窗口；批量操作进度可视化。

## 可访问性（A11y）
- 键盘导航、焦点管理与跳转链接；可见焦点环与色盲安全色。
- 语义 HTML 与 ARIA 属性；图片与图标 `alt/aria-label` 完整。
- 高对比度模式与字号放大适配。

## 国际化（i18n）
- 统一文案来源与占位（避免硬编码中文/英文混用）；关键错误信息以代码驱动映射。
- 支持语言切换与记忆；日期与货币格式本地化；体育与市场术语统一词汇表。

## 性能与工程实践
- SSR / Suspense / Streaming
  - 使用 App Router 的 `fetch` + `cache/revalidate`，上游 API 加缓存层；首屏内容流式输出，交互段落渐进增强。
- 列表与图表优化
  - 虚拟化列表（≥100 行）；节流/去抖；仅必要字段更新触发渲染。
- 资源优化
  - `next/image`、`preload`/`prefetch` 关键资源；图标统一 SVG；减少未用依赖。
- 代码组织与分割
  - 路由级/组件级动态加载；按需导入与变体复用；减少重复样式。
- 状态与数据
  - 统一请求层与错误模型；引入缓存库（如 `@tanstack/react-query` 或保留现有 hooks + SWR 风格）；幂等操作自动重试与离线提示。

## 实施计划（里程碑）
- 里程碑 1：设计系统落地
  - 建立 Token Bridge（Tailwind ↔ AntD）；统一暗/亮模式；组件库基础套件（按钮/输入/选择/Modal/Toast/表单规则）。
- 里程碑 2：高频页面重构
  - 市场列表与详情 + 投注单；我的账户（仓位/订单/钱包）；奖励与签到；体育实时页基础态与重连提示。
- 里程碑 3：后台与复杂场景
  - 管理后台表格/表单一致化；批量操作与反馈；表格虚拟化与大数据性能优化。
- 里程碑 4：工程与性能
  - SSR 流水、缓存与重试；资源优化与代码分割；A11y 与 i18n 完整性检查。

## 风险控制与回滚
- 渐进式迁移：页面/组件逐步替换，保持接口与路由稳定；关键路径设 A/B。
- 回滚策略：保留旧组件与主题配置，出问题快速切换；灰度发布与监控告警。

## 验收与度量
- 任务完成率与缺陷率；TTI/TBT/LCP/CLS；移动端交互成功率；无障碍检测得分。
- 用户满意度（问卷/内嵌反馈）；关键转化（下单成功率、领取成功率）。

## 落地清单（示例）
- 建立 `Design Tokens`：颜色/间距/圆角/阴影/字号；Tailwind/AntD 映射完成。
- 组件库基础 10+ 个组件与规范文档；Toast/Modal/Confirm 统一。
- 导航统一：新顶栏与侧边栏；移动端底部 Tab 与悬浮 CTA。
- 页面重构：市场列表/详情/我的账户/奖励签到/体育实时页；统一骨架、空态、错误态。
- 性能优化与工程改造：列表虚拟化、缓存与重试、SSR streaming、资源优化。

> 注：以上方案完全贴合当前技术栈（Tailwind + Radix + AntD 互操作 + Next App Router），在不引入大规模新依赖的前提下实现统一体验与工程可维护性。