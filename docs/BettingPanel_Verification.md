# 下注面板验证设计文档

> 版本：1.0  
> 更新日期：2026-01-09  
> 目标：定义赛前、赛中、赛后三阶段下注面板的验证测试方案

---

## 1. 测试环境准备

### 1.1 数据准备

| 测试场景 | 所需数据 | 获取方式 |
|----------|----------|----------|
| 赛前测试 | 未开始的比赛 | NBA API 自动获取或后台创建 |
| 赛中测试 | 进行中的比赛 | 使用模拟接口 `/sim/start` |
| 赛后测试 | 已结束的比赛 | 使用结算接口 `/sim/finish` |

### 1.2 账户准备

| 准备项 | 说明 |
|--------|------|
| 测试钱包 | MetaMask 连接，有足够 KMARK 余额 |
| 测试订单 | 在各阶段比赛中预置下注订单 |

---

## 2. 赛后面板验证用例

### 2.1 UI 展示验证

| 用例ID | 测试项 | 预期结果 | 验证方法 |
|--------|--------|----------|----------|
| POST-01 | 面板标题 | 显示 "🏆 比赛已结束" 标签 | 目视检查 |
| POST-02 | 最终比分 | 正确显示双方得分，获胜方高亮 | 目视检查 |
| POST-03 | 获胜方显示 | 显示 "🎉 XX 获胜" 或 "🤝 平局" | 目视检查 |
| POST-04 | 最终赔率 | 显示定格的赔率值，获胜方边框高亮 | 目视检查 |
| POST-05 | 订单摘要 | 显示总下注、获胜订单数、可领取金额 | 数据校验 |
| POST-06 | 余额显示 | 显示当前 KMARK 余额 | 数据校验 |

### 2.2 控件隐藏验证

| 用例ID | 测试项 | 预期结果 | 验证方法 |
|--------|--------|----------|----------|
| POST-10 | 订单类型切换 | 不可见 | DOM 检查 |
| POST-11 | 金额输入框 | 不可见 | DOM 检查 |
| POST-12 | 杠杆滑块 | 不可见 | DOM 检查 |
| POST-13 | 确认下注按钮 | 不可见 | DOM 检查 |
| POST-14 | 平仓按钮 | 不可见 | DOM 检查 |
| POST-15 | 限价单设置 | 不可见 | DOM 检查 |

### 2.3 功能验证

| 用例ID | 测试项 | 预期结果 | 验证方法 |
|--------|--------|----------|----------|
| POST-20 | 余额刷新 | 点击刷新按钮后余额更新 | 功能测试 |
| POST-21 | 领取收益 | 在"我的预测"中获胜订单可点击领取 | 功能测试 |
| POST-22 | 订单摘要计算 | 统计数据与实际订单一致 | 数据校验 |

---

## 3. 赛前/赛中面板验证用例

### 3.1 赛前面板

| 用例ID | 测试项 | 预期结果 | 验证方法 |
|--------|--------|----------|----------|
| PRE-01 | 面板标题 | 显示 "下注面板" | 目视检查 |
| PRE-02 | 赔率显示 | 显示 preOdds，无变化动画 | 目视检查 |
| PRE-03 | 选项可点击 | 点击后切换选中状态 | 功能测试 |
| PRE-04 | 市价单/限价单 | 切换正常，限价单显示目标赔率输入 | 功能测试 |
| PRE-05 | 金额输入 | 可输入数字，超额显示警告 | 功能测试 |
| PRE-06 | 杠杆调节 | 滑块可调节，实际投入计算正确 | 功能测试 |
| PRE-07 | 确认下注 | 正常流程：签名→提交→成功 | 功能测试 |

### 3.2 赛中面板

| 用例ID | 测试项 | 预期结果 | 验证方法 |
|--------|--------|----------|----------|
| LIVE-01 | 赔率实时更新 | SSE 推送后赔率数值变化 | 功能测试 |
| LIVE-02 | 变化动画 | 上涨绿色▲，下跌红色▼ | 目视检查 |
| LIVE-03 | 比分实时更新 | SSE 推送后比分变化 | 功能测试 |
| LIVE-04 | 下注功能 | 同赛前，可正常下注 | 功能测试 |

---

## 4. 自动化测试脚本

### 4.1 浏览器测试流程

```javascript
// 赛后面板验证脚本
async function verifyPostMatchPanel(page, matchId) {
  // 1. 导航到已结束比赛
  await page.goto(`/sport/${matchId}`);
  await page.waitForSelector('.match-result-panel');
  
  // 2. 验证结果标签
  const badge = await page.textContent('.result-badge');
  assert(badge.includes('比赛已结束'));
  
  // 3. 验证比分显示
  const scores = await page.$$eval('.team-score .score', els => els.map(e => e.textContent));
  assert(scores.length === 2);
  
  // 4. 验证下注控件隐藏
  const betAmountInput = await page.$('.bet-amount-section input');
  assert(betAmountInput === null, '金额输入框应隐藏');
  
  const leverageSlider = await page.$('.leverage-slider');
  assert(leverageSlider === null, '杠杆滑块应隐藏');
  
  // 5. 验证订单摘要
  if (await page.$('.orders-summary')) {
    const totalBet = await page.textContent('.stat-value:first-child');
    assert(totalBet.includes('KMARK'));
  }
  
  console.log('✅ 赛后面板验证通过');
}
```

### 4.2 API 测试

```bash
# 1. 创建测试市场
curl -X POST http://localhost:8080/api/v1/admin/markets \
  -H "Content-Type: application/json" \
  -d '{"title": "Test vs Test", "start_time": "2026-01-09T10:00:00Z"}'

# 2. 模拟比赛结束
curl -X POST http://localhost:8080/api/v1/sports/live/sim/finish \
  -d '{"match_id": "123", "home": 108, "away": 102}'

# 3. 验证市场状态
curl http://localhost:8080/api/v1/sports/live/view?match_id=123
```

---

## 5. 验证检查清单

### 5.1 赛后面板完整检查

- [ ] 面板背景色变为深色渐变
- [ ] "🏆 比赛已结束" 标签显示
- [ ] 最终比分正确，获胜方有绿色边框
- [ ] 获胜方文字正确显示
- [ ] 最终赔率显示，获胜方有橙色边框
- [ ] 订单摘要正确计算（如有订单）
- [ ] 余额显示且可刷新
- [ ] 下注相关控件已隐藏（非禁用）
- [ ] "我的预测"中领取按钮功能正常

### 5.2 回归测试

- [ ] 赛前比赛下注功能正常
- [ ] 赛中实时赔率更新正常
- [ ] 限价单创建功能正常
- [ ] 页面刷新后状态保持正确

---

## 6. 问题排查指南

| 问题现象 | 可能原因 | 排查步骤 |
|----------|----------|----------|
| 赛后仍显示下注控件 | `isMatchFinished` 判断失败 | 检查 `matchData.status` 值 |
| 比分为 0:0 | 后端未返回比分 | 检查 `/live/view` 返回值 |
| 订单摘要为空 | 订单未关联 market_id | 检查 `fetchUserOrders` 过滤条件 |
| 领取按钮无反应 | `claimOrder` API 失败 | 检查网络请求和Error |

---

*文档结束*
