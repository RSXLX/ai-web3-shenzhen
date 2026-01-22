# SportDetailView 组件化重构计划

## 📊 当前状态分析

**文件大小**: 4172 行, 124KB  
**问题**: 所有功能都写在一个文件里，难以维护和复用

## 🎯 重构目标

将 `SportDetailView.vue` 拆分为多个可复用组件，目标是将主文件减少到 **500 行以下**。

## 📦 已有组件清单

以下组件已经在 `src/components/sport/` 目录中创建好，但 **未被使用**：

| 组件 | 文件 | 功能 | 状态 |
|------|------|------|------|
| MatchHeader | `MatchHeader.vue` | 比赛头部（队伍、比分、状态） | ⏳ 待集成 |
| BettingPanel | `BettingPanel.vue` | 下注面板（赔率选择、金额、杠杆） | ⏳ 待集成 |
| MatchResultPanel | `MatchResultPanel.vue` | 赛后结果面板 | ⏳ 待集成 |
| PlayerModal | `PlayerModal.vue` | 球员详情弹窗 | ⏳ 待集成 |
| MatchStatsModal | `MatchStatsModal.vue` | 比赛统计弹窗 | ⏳ 待集成 |
| LimitOrdersPanel | `LimitOrdersPanel.vue` | 限价单管理 | ⏳ 待集成 |
| PredictionsPanel | `PredictionsPanel.vue` | 我的预测列表 | ⏳ 待集成 |
| HistoryMatchups | `HistoryMatchups.vue` | 历史对阵记录 | ⏳ 待集成 |
| TeamDetailCard | `TeamDetailCard.vue` | 球队详情卡片 | ⏳ 待集成 |
| WinRateChart | `WinRateChart.vue` | 胜率走势图 | ⏳ 待集成 |

## 📋 重构步骤

### Phase 1: 模态框组件替换 (低风险)
- [ ] 替换球员详情模态框 → `PlayerModal`
- [ ] 替换比赛统计模态框 → `MatchStatsModal`

### Phase 2: 头部和结果面板 (中风险)
- [ ] 替换比赛头部 → `MatchHeader`
- [ ] 替换赛后结果面板 → `MatchResultPanel`

### Phase 3: 图表组件 (中风险)
- [ ] 胜率走势图 → `WinRateChart` (需要重新连接数据流)

### Phase 4: 下注相关 (高风险，需要仔细处理状态)
- [ ] 下注面板 → `BettingPanel` (需要处理复杂的状态和事件)
- [ ] 限价单面板 → `LimitOrdersPanel`

### Phase 5: 辅助面板
- [ ] 我的预测 → `PredictionsPanel`
- [ ] 历史对阵 → `HistoryMatchups`
- [ ] 球队详情 → `TeamDetailCard`

## 🔧 实施策略

每个阶段:
1. **备份**: 确认 git 状态
2. **集成**: 导入组件并替换内联代码
3. **测试**: 验证功能正常工作
4. **清理**: 删除已被替换的代码

## ⚠️ 注意事项

1. **状态管理**: 很多状态需要 prop drilling 或使用 provide/inject
2. **事件处理**: 需要正确设置 emit 事件
3. **样式冲突**: scoped CSS 可能需要调整
4. **类型定义**: 确保 TypeScript 类型一致

## 📈 预期收益

- 主文件从 4000+ 行减少到 ~500 行
- 组件可在其他页面复用
- 更容易进行单元测试
- 更好的代码组织和维护性
