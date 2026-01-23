---
status: 已审核
version: 1.0
last_updated: 2026-01-23
reviewer: 用户
---

# 排行榜 UI 优化需求设计

## 1. 背景与目标

当前排行榜页面设计较为简陋，缺乏 KMarket 应有的 Premium 感。本需求旨在通过全新的视觉设计提升用户体验，利用 Glassmorphism 和高级动效打造一流的视觉效果。

## 2. 设计原则 (Design Aesthetics)

- **Premium Dark Mode**: 保持深色基调 (`#0A0B0C`, `#141517`)，引入更丰富的层次感。
- **Glassmorphism**: 使用 `backdrop-filter: blur` 和半透明背景来包裹内容。
- **Visual Hierarchy**: 强调 Top 3，弱化普通排名。
- **Micro-interactions**: 行的 Hover 效果、加载动画、文本颜色过渡。

## 3. 功能需求

### 3.1 头部区域

- **Header**: 居中显示标题 "Leaderboard"，配以金色/铜色渐变文字或图标。
- **Subtitle**: 简短描述，使用辅助色。
- **Background**: 页面顶部增加微弱的径向渐变 (Glow)，颜色取自 Brand Color (#E8A566)，增加氛围感。

### 3.2 列表设计

- **Card/Container**: 整个表格包裹在一个半透明的卡片中，带细微边框 (`border-white/5`)。
- **Columns**:
  - **Rank**:
    - Rank 1: 金色徽章/发光效果
    - Rank 2: 银色徽章
    - Rank 3: 铜色徽章
    - Others: 灰色数字
  - **Trader**: 显示头像 (Blockies/Jazzicon) 和地址。
  - **PNL**: 绿色/红色高亮，粗体显示。
  - **Trades**: 辅助色显示。
- **Interaction**:
  - Hover on row: 背景色轻微变亮 (`bg-white/5`)，光标变为 pointer。
  - Address click: 复制地址并提示。

### 3.3 响应式

- 移动端适配：缩小 Padding，可能隐藏非核心列（如 Trades），但保持 PNL 和 Trader 可见。

## 4. 假设与约束

- 不修改后端 API，仅优化前端展示。
- 使用原生 CSS 变量 (`src/style.css`) 保持一致性。
- 时间周期筛选器暂时隐藏（后端不支持），但 UI 上保留位置供未来扩展（或暂时移除）。

## 5. 验收标准

1. 页面视觉效果显著提升，接近 "Premium Defi App" 风格。
2. Top 3 排名有明显视觉区分。
3. 交互流畅，无视觉 bug。
