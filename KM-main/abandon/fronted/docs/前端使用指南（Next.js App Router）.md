## 概述与技术栈
- 技术栈：Next.js 14（App Router）+ React 18 + TypeScript + Tailwind CSS + Shadcn 组件 + Ant Design Web3
- 关键文件：package 脚本与依赖 <mcfile name="package.json" path="c:/Users/94447/Desktop/crypto/KM/fronted/package.json"></mcfile>，全局布局 <mcfile name="layout.tsx" path="c:/Users/94447/Desktop/crypto/KM/fronted/app/layout.tsx"></mcfile>，Tailwind 配置 <mcfile name="tailwind.config.js" path="c:/Users/94447/Desktop/crypto/KM/fronted/tailwind.config.js"></mcfile>

## 环境准备
- Node 版本建议：>= 18
- 包管理器：npm（或兼容的 pnpm/yarn，根据你的偏好）
- 环境变量：复制 `.env.example` 为 `.env.local` 并按需填写 <mcfile name=".env.example" path="c:/Users/94447/Desktop/crypto/KM/fronted/.env.example"></mcfile>

## 安装与启动
- 安装依赖：`npm i`
- 本地启动：`npm run dev`，默认端口 3000
- 反向代理：`/api/v1/*` → `http://127.0.0.1:8080/api/v1/*`（需保证后端在 8080）<mcfile name="next.config.js" path="c:/Users/94447/Desktop/crypto/KM/fronted/next.config.js"></mcfile>

## 环境变量说明
- 基础：`NEXT_PUBLIC_API_BASE_URL`、`NEXT_PUBLIC_API_DEBUG`
- 钱包/链：`NEXT_PUBLIC_WC_PROJECT_ID`、`NEXT_PUBLIC_EVM_NETWORK`、`NEXT_PUBLIC_SOLANA_NETWORK` 等
- 将在文档中列出“最小可运行”配置清单，并标注来源文件 <mcfile name=".env.example" path="c:/Users/94447/Desktop/crypto/KM/fronted/.env.example"></mcfile>

## 目录结构导航
- 路由与页面：`app/**`，首页 <mcfile name="page.tsx" path="c:/Users/94447/Desktop/crypto/KM/fronted/app/page.tsx"></mcfile>，管理区 <mcfolder name="app/admin" path="c:/Users/94447/Desktop/crypto/KM/fronted/app/admin"></mcfolder>，API 路由 <mcfolder name="app/api" path="c:/Users/94447/Desktop/crypto/KM/fronted/app/api"></mcfolder>
- 组件：<mcfolder name="components" path="c:/Users/94447/Desktop/crypto/KM/fronted/components"></mcfolder>（UI 原子、布局、市场、体育、钱包）
- 工具与客户端：<mcfolder name="lib" path="c:/Users/94447/Desktop/crypto/KM/fronted/lib"></mcfolder>（含 API 客户端 <mcfile name="apiClient.ts" path="c:/Users/94447/Desktop/crypto/KM/fronted/lib/apiClient.ts"></mcfile>、Web3、Solana、体育等），体育映射示例 <mcfile name="mapper.ts" path="c:/Users/94447/Desktop/crypto/KM/fronted/lib/sports/mapper.ts"></mcfile>
- Hooks：<mcfolder name="hooks" path="c:/Users/94447/Desktop/crypto/KM/fronted/hooks"></mcfolder>；类型：<mcfolder name="types" path="c:/Users/94447/Desktop/crypto/KM/fronted/types"></mcfolder>
- 样式：全局样式 <mcfile name="globals.css" path="c:/Users/94447/Desktop/crypto/KM/fronted/app/globals.css"></mcfile>

## 路由与访问控制
- App Router：`/markets`、`/leaderboard`、`/news`、`/sports-betting` 等
- 动态路由：示例 `app/football/[id]/page.tsx`
- 中间件保护：`/admin/*` 受 <mcfile name="middleware.ts" path="c:/Users/94447/Desktop/crypto/KM/fronted/middleware.ts"></mcfile> 控制

## API 调用规范
- HTTP 客户端：使用 <mcfile name="apiClient.ts" path="c:/Users/94447/Desktop/crypto/KM/fronted/lib/apiClient.ts"></mcfile> 封装（基址、超时、去重、402 支付自动处理与轮询重试）
- 文档将给出：GET/POST 示例、错误处理、取消与重试要点、与 `NEXT_PUBLIC_API_BASE_URL` 的关系

## 状态与 Provider
- 钱包 Provider：EVM（Ant Design Web3 + Wagmi）<mcfile name="AntWeb3Provider.tsx" path="c:/Users/94447/Desktop/crypto/KM/fronted/components/providers/AntWeb3Provider.tsx"></mcfile>；Solana 同步 <mcfile name="WalletStateSync.tsx" path="c:/Users/94447/Desktop/crypto/KM/fronted/components/providers/WalletStateSync.tsx"></mcfile>
- 全局 Provider 注入：在 <mcfile name="layout.tsx" path="c:/Users/94447/Desktop/crypto/KM/fronted/app/layout.tsx"></mcfile> 中说明使用方式

## 样式系统与 UI
- Tailwind 使用规范：类名组织、主题与暗色模式（`darkMode=class`）<mcfile name="tailwind.config.js" path="c:/Users/94447/Desktop/crypto/KM/fronted/tailwind.config.js"></mcfile>
- 全局样式入口与常用工具类：<mcfile name="globals.css" path="c:/Users/94447/Desktop/crypto/KM/fronted/app/globals.css"></mcfile>
- 组件演示与开发：Storybook 启动与示例 <mcfile name=".storybook/main.ts" path="c:/Users/94447/Desktop/crypto/KM/fronted/.storybook/main.ts"></mcfile>

## 本地开发工作流
- 常用命令：`dev`、`build`、`start`、`lint`、`type-check`、`test`（Vitest）
- E2E：Playwright 基础配置与运行 <mcfile name="playwright.config.ts" path="c:/Users/94447/Desktop/crypto/KM/fronted/playwright.config.ts"></mcfile>
- 事件脚本：`event-listener`、`init:test:usdc`（来源 <mcfolder name="scripts" path="c:/Users/94447/Desktop/crypto/KM/fronted/scripts"></mcfolder>）

## 构建与部署
- 生产构建：`npm run build`，运行：`npm start`
- Netlify 配置与注意事项（重写、安全头等）<mcfile name="netlify.toml" path="c:/Users/94447/Desktop/crypto/KM/fronted/netlify.toml"></mcfile>

## 常见问题（FAQ）
- 端口占用与代理冲突、环境变量缺失、后端未启动导致 502/超时
- 管理页权限受中间件限制、类型检查失败的定位方法

## 交付形式
- 将以 Markdown 文档输出，并存放至 `docs/frontend-usage.md`（或你指定的位置）
- 文档包含完整命令、示例代码片段、路径引用与注意事项，开箱即用