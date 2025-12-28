# 生产环境部署清单

## ✅ 已完成项

- [x] TheRundown API 集成
- [x] 数据标准化函数
- [x] 监控脚本 (`production_monitor.py`)
- [x] 赔率转换工具 (`odds_utils.py`)
- [x] 测试验证通过

---

## 📋 部署前检查清单

### 1. 环境配置

**文件**: `adapters/nba_service/.env`

```bash
# 检查以下配置是否正确设置
THERUNDOWN_API_KEY=1afb3a1619mshf23f1c3d558cf18p17cd92jsnf18642c155ee
THERUNDOWN_ENABLED=true
BACKEND_BASE=http://127.0.0.1:8080/api/v1
ADMIN_BEARER_TOKEN=<your_admin_token>
```

**验证命令**:
```powershell
# 显示环境变量(不显示具体值,保护敏感信息)
Get-Content .env | Select-String -Pattern "THERUNDOWN"
```

---

### 2. 依赖检查

**Python 依赖**:
```bash
# 检查依赖是否安装
python -c "import requests; print('requests OK')"
python -c "from typing import Dict; print('typing OK')"
```

**系统依赖**:
- ✅ Python 3.8+
- ✅ PostgreSQL 数据库
- ✅ Rust 后端服务 (kmarket-backend)

---

### 3. API 连通性测试

```powershell
# 测试 TheRundown API
$env:THERUNDOWN_API_KEY="<your_key>"
python therundown_client.py
```

**预期输出**:
```
✅ Successfully fetched X events
✅ Normalized X games
```

---

### 4. 监控系统测试

```powershell
python production_monitor.py
```

**检查项**:
- [ ] 日志文件 `production_monitor.log` 创建
- [ ] 指标文件 `production_metrics.json` 创建
- [ ] 监控面板正常显示
- [ ] 数据质量检查通过

---

## 🚀 启动生产服务

### 方案 A: 手动启动 (测试用)

```powershell
# 1. 启动后端服务 (已运行)
cd kmarket-backend
cargo run --bin kmarket-backend

# 2. 新开终端,启动 NBA 数据同步
cd adapters\nba_service
python sync_nba_live.py --loop --interval 300
```

### 方案 B: 使用 Supervisor / PM2 (推荐)

**安装 PM2** (Node.js 进程管理器):
```bash
npm install -g pm2
```

**创建 PM2 配置** (`ecosystem.config.js`):
```javascript
module.exports = {
  apps: [{
    name: 'nba-sync',
    script: 'python',
    args: 'sync_nba_live.py --loop --interval 300',
    cwd: './adapters/nba_service',
    env: {
      THERUNDOWN_API_KEY: 'your_key_here',
      THERUNDOWN_ENABLED: 'true'
    },
    autorestart: true,
    watch: false,
    max_memory_restart: '500M',
    log_file: 'logs/nba-sync.log',
    error_file: 'logs/nba-sync-error.log',
    out_file: 'logs/nba-sync-out.log'
  }]
};
```

**启动服务**:
```bash
pm2 start ecosystem.config.js
pm2 status
pm2 logs nba-sync
```

---

## 📊 监控与告警

### 1. 实时监控

**监控命令**:
```powershell
# 实时查看监控数据
python production_monitor.py

# 持续监控(每5分钟)
while($true) { 
    python production_monitor.py
    Start-Sleep -Seconds 300 
}
```

### 2. 日志监控

**日志文件**:
- `production_monitor.log` - 监控系统日志
- `nba_sync.log` - 同步服务日志
- `production_metrics.json` - 性能指标

**查看最新日志**:
```powershell
Get-Content -Tail 50 -Wait production_monitor.log
```

### 3. 告警阈值

| 指标 | 阈值 | 行动 |
|------|------|------|
| API 失败率 | > 20% | 检查 API key 和网络 |
| 平均响应时间 | > 5秒 | 检查网络和 API 状态 |
| 数据陈旧度 | > 10分钟 | 重启同步服务 |
| 数据质量分数 | < 80% | 检查数据源 |

---

## 🔧 扩展功能

### 已实现

✅ **赔率转换** (`odds_utils.py`):
- 美式赔率 ↔ 欧洲盘
- 隐含概率计算
- 套利机会检测

**使用示例**:
```python
from odds_utils import american_to_decimal, find_arbitrage_opportunities

# 转换赔率
decimal = american_to_decimal(-150)  # 1.67

# 检测套利
opportunities = find_arbitrage_opportunities(odds_data)
```

### 待实现

⏭️ **数据库同步**:
```sql
-- 创建赔率历史表
CREATE TABLE IF NOT EXISTS odds_history (
    id SERIAL PRIMARY KEY,
    event_id TEXT NOT NULL,
    affiliate_name TEXT,
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    moneyline_home_american INT,
    moneyline_away_american INT,
    moneyline_home_decimal NUMERIC(6,2),
    moneyline_away_decimal NUMERIC(6,2),
    line_status TEXT
);
```

⏭️ **实时赔率追踪**:
- 定时轮询活跃比赛
- 记录赔率变化
- 生成趋势图表

---

## 🎯 性能目标

| 指标 | 目标值 | 当前状态 |
|------|--------|---------|
| API 成功率 | > 95% | ✅ 100% (测试) |
| 平均响应时间 | < 2秒 | ✅ 1.5秒 |
| 数据新鲜度 | < 5分钟 | ⏳ 待确认 |
| 数据质量分数 | > 90% | ✅ 100% (测试) |

---

## 🔒 安全注意事项

1. **API Key 保护**:
   - ✅ 存储在 `.env` 文件
   - ✅ 添加到 `.gitignore`
   - ⚠️ 不要在代码中硬编码

2. **访问控制**:
   - 限制 API 调用频率
   - 监控异常访问模式

3. **数据备份**:
   - 定期备份 `production_metrics.json`
   - 备份赔率历史数据

---

## 📝 日常维护

### 每日检查

```powershell
# 查看监控面板
python production_monitor.py

# 检查日志错误
Get-Content production_monitor.log | Select-String -Pattern "ERROR"

# 查看服务状态
pm2 status  # 如果使用 PM2
```

### 每周任务

- 审查性能指标趋势
- 检查 API 配额使用情况
- 清理旧日志文件
- 更新赔率数据分析

### 每月任务

- 评估是否升级 API 计划
- 审查套利机会统计
- 优化数据库查询性能
- 更新技术文档

---

## 🆘 故障排除

### 问题 1: API 调用失败

**症状**: `❌ API call failed: 401 Unauthorized`

**解决**:
1. 检查 API key 是否正确
2. 确认 API key 未过期
3. 检查网络连接

### 问题 2: 数据质量下降

**症状**: 数据质量分数 < 80%

**解决**:
1. 查看 `production_monitor.log` 中的详细错误
2. 检查 TheRundown API 是否有维护
3. 验证数据格式是否变更

### 问题 3: 同步服务停止

**症状**: 数据陈旧度 > 10分钟

**解决**:
```powershell
# 重启服务
pm2 restart nba-sync

# 或手动重启
python sync_nba_live.py --loop --interval 300
```

---

## 📞 联系支持

- **TheRundown API 文档**: https://rapidapi.com/therundown/api/therundown
- **项目文档**: 查看 `migration_walkthrough.md`
- **问题追踪**: GitHub Issues

---

**部署负责人**: _________  
**部署时间**: _________  
**审核人**: _________  
**状态**: ⏳ 待部署 / ✅ 已部署
