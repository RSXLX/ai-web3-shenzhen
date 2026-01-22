# 赔率校验功能部署说明

## 问题
SQLx 迁移系统检测到已有迁移文件被修改，无法自动运行新迁移。

## 解决方案
使用手动 SQL 脚本直接添加字段（适用于开发环境）。

---

## 部署步骤

### 步骤 1: 执行数据库脚本
在你的 PostgreSQL 客户端（如 DBeaver、pgAdmin 或 psql）中执行 [`manual-migration.sql`](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/manual-migration.sql)

或者使用命令行（需要配置数据库密码）：
```powershell
# 方法 1: 直接使用 psql（需要设置 PGPASSWORD 环境变量）
$env:PGPASSWORD = "你的数据库密码"
psql -h localhost -U postgres -d kmarket -f manual-migration.sql
```

**脚本内容**：
- 添加 8 个新字段到 `orders` 表
- 创建 3 个索引
- 添加字段注释
- ✅ 可重复执行（使用 IF NOT EXISTS 检查）

### 步骤 2: 启动后端服务
```powershell
cargo run --bin kmarket-backend
```

### 步骤 3: 运行测试
```powershell
.\test-odds-simple.ps1
```

---

## 预期测试结果

### ✅ 成功的测试
```
=== Step 1: Query Active Markets ===
Market ID: X, Match ID: Y

=== Step 2: Push Odds Data ===
Odds pushed successfully

=== Test 1: Valid Market Order ===
SUCCESS: Order created

=== Test 2: Expired Odds ===
SUCCESS: Correctly rejected (Odds too old)

=== Test 3: Large Slippage ===
SUCCESS: Correctly rejected (Slippage too high)
```

---

## 验证功能是否正常

运行以下查询检查字段是否已添加：
```sql
SELECT 
    column_name, 
    data_type, 
    column_default,
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'orders' 
  AND column_name IN (
    'order_type', 'submitted_odds', 'validated_odds', 
    'odds_tick_id', 'odds_tick_ts', 'limit_odds', 
    'limit_expires_at', 'filled_at'
  )
ORDER BY ordinal_position;
```

预期看到 8 行结果。

---

## 可能的问题

### 问题 1: 数据库连接失败
**症状**: `psql: error: connection to server failed`
**解决**: 
1. 确认 PostgreSQL 服务正在运行
2. 检查 `.env` 文件中的 `DATABASE_URL` 配置
3. 使用数据库 GUI 工具（如 DBeaver）手动执行 SQL

### 问题 2: 测试脚本无法连接后端
**症状**: `无法连接到远程服务器`
**解决**: 确保后端服务已启动并监听 `http://127.0.0.1:8080`

### 问题 3: 赔率数据不存在
**症状**: `ODDS_VALIDATION_FAILED: NO_ODDS_DATA`
**解决**: 测试脚本会自动推送赔率数据，确保 `POST /api/v1/odds` 接口正常工作

---

## 快速命令清单

```powershell
# 1. 进入项目目录
cd c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\kmarket-backend

# 2. 手动执行 SQL（在数据库客户端中）
# 打开 manual-migration.sql 并执行

# 3. 启动后端
cargo run --bin kmarket-backend

# 4. 新开一个终端运行测试
.\test-odds-simple.ps1
```
