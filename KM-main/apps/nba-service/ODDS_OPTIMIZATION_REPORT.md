# NBA 赔率系统优化报告

## 优化日期: 2026-01-20

## 发现的问题

### 1. TheRundown API 限额耗尽
- **状态**: ❌ 429 - MONTHLY quota exceeded
- **影响**: 无法获取实时赔率数据
- **现有数据**: 仅 6 条 therundown 来源数据

### 2. 数据来源单一
- **原问题**: 仅依赖 TheRundown，无容错
- **解决方案**: 实现多源聚合策略

### 3. 赔率验证缺失
- **原问题**: 无隐含概率检查
- **解决方案**: 添加 `_validate_odds()` 验证函数

### 4. 回退机制缺失
- **原问题**: API 失败时无数据可用
- **解决方案**: 添加数据库历史赔率回退

---

## 实施的优化

### 1. 多源赔率聚合 (`app.py`)
```
优先级:
1. TheRundown API (专业赔率)
2. Polymarket (预测市场)
3. NBA API (官方)
4. 数据库历史赔率 (回退)
```

### 2. 赔率验证逻辑 (`_validate_odds`)
- 规则1: 赔率 >= 1.01
- 规则2: 隐含概率和 85%-115%
- 规则3: NBA赔率不超过20

### 3. 新增文件
- `multi_source_odds.py` - 多源赔率聚合器
- `check_db_status.py` - 数据库状态检查
- `test_odds_optimization.py` - 优化测试脚本

### 4. 增强日志
- 添加隐含概率到日志
- 跳过无效赔率时输出警告

---

## 测试结果

| 测试项 | 状态 | 说明 |
|--------|------|------|
| 赔率验证 | ✅ | 7/7 测试用例通过 |
| 球队匹配 | ✅ | 5/5 球队ID映射正确 |
| Polymarket | ✅ | API可用（当前无活跃NBA市场）|
| 回退赔率 | ✅ | 数据库获取37条历史赔率 |
| 多源获取 | ✅ | 正确执行回退策略 |

---

## 数据库状态

```
odds_ticks 表: 12,826 条
- sim: 11,659 条 (模拟)
- sse: 961 条
- seed: 200 条
- therundown: 6 条
```

---

## 后续建议

### 高优先级
1. **升级 TheRundown API 套餐** - 当前 BASIC 方案月度配额已耗尽
2. **启用 The Odds API** - 设置环境变量 `ODDS_API_KEY`（免费500次/月）

### 中优先级
3. **添加赔率监控告警** - 当所有来源失败时通知
4. **实现赔率缓存** - 减少API调用频率

### 低优先级
5. **添加更多数据源** - ESPN赔率估算、其他预测市场

---

## 环境变量配置

```bash
# 必需
DATABASE_URL=postgresql://...

# 可选（推荐配置）
THERUNDOWN_API_KEY=xxx  # RapidAPI Key
ODDS_API_KEY=xxx        # The Odds API Key (免费层500次/月)
THERUNDOWN_ENABLED=true # 启用/禁用 TheRundown
```

---

## 相关文件

- `apps/nba-service/app.py` - 主要逻辑（已优化）
- `apps/nba-service/therundown_client.py` - TheRundown 客户端
- `apps/nba-service/polymarket_client.py` - Polymarket 客户端
- `apps/nba-service/multi_source_odds.py` - 多源聚合器（新增）
- `apps/backend/src/models/odds_tick.rs` - 后端赔率模型
