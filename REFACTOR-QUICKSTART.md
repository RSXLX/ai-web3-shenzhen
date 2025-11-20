# 🚀 前后端分离重构 - 快速开始指南

> **阅读时间**: 5分钟
> **完整计划**: [REFACTOR-PLAN.md](./REFACTOR-PLAN.md)
> **检查清单**: [PHASE-CHECKLIST.md](./PHASE-CHECKLIST.md)

---

## 📌 一句话总结

**将前端的管理员合约操作(包含私钥)迁移到Rust后端,前端删除50个API Routes,实现真正的前后端分离。**

---

## 🎯 为什么要重构?

### 当前问题

```
❌ 前端Next.js有50个API Routes (应该只有5个用于SSR)
❌ 管理员私钥存在前端环境变量 (MARKET_OWNER_PRIVATE_KEY)
❌ 前端执行合约操作 (create_onchain/route.ts 使用私钥签名)
❌ 前端代理所有后端请求 (多一次网络跳转)
```

### 重构后

```
✅ 前端删除23+个API Routes,变回纯前端
✅ 管理员私钥仅在后端 (ADMIN_PRIVATE_KEY)
✅ 后端统一管理合约操作
✅ 前端直接调用后端API (减少网络跳转)
```

---

## ⏱️ 时间线

```
Week 1 (5天):
  Day 1-2: Phase 1 - 后端合约API完善
  Day 3-4: Phase 2 - 前端API清理
  Day 5:   Phase 3 - 环境变量迁移

Week 2 (3天):
  Day 1-2: Phase 4 - 测试验证
  Day 3:   Phase 5 - 代码优化

总计: 8天 (可压缩到6天)
```

---

## 🔄 实施流程

### Phase 1: 后端合约API完善 (2-3天)

**目标**: 后端能独立提供所有管理端合约操作API

**核心任务**:
1. 扩展 `kmarket-backend/src/onchain/eth.rs`
   - 添加 `create_market()` 方法
   - 添加 `update_market_status()` 方法
   - 添加 `cancel_market()` 方法
   - 添加 `withdraw_platform_fee()` 方法

2. 创建 `kmarket-backend/src/routes/admin_onchain.rs`
   - `POST /api/v1/admin/onchain/markets/create`
   - `PUT /api/v1/admin/onchain/markets/{id}/status`
   - `POST /api/v1/admin/onchain/markets/{id}/cancel`
   - `POST /api/v1/admin/onchain/markets/{id}/withdraw-fee`

3. 添加CORS支持
   - 安装 `actix-cors`
   - 配置允许前端跨域

**验收标准**:
```bash
# 1. 编译成功
cd kmarket-backend
cargo build --release

# 2. 启动后端
./target/release/kmarket-backend

# 3. 测试API
curl -X POST http://localhost:8080/api/v1/admin/onchain/markets/create \
  -H "Authorization: Bearer YOUR_JWT" \
  -d '{"title":"Test","optionA":"Yes","optionB":"No",...}'
```

---

### Phase 2: 前端API清理 (1-2天)

**目标**: 删除所有不必要的API Routes,前端直接调用后端

**核心任务**:
1. 创建统一API客户端
   - `fronted/lib/api/client.ts` - 基础HTTP客户端
   - `fronted/lib/api/admin.ts` - 管理端API封装
   - `fronted/lib/api/types.ts` - TypeScript类型

2. 替换所有API调用
   ```typescript
   // 旧代码
   fetch('/api/admin/markets/create_onchain', {...})

   // 新代码
   import { adminApi } from '@/lib/api'
   adminApi.markets.onchain.create({...})
   ```

3. 删除API Routes
   ```bash
   rm -rf fronted/app/api/admin/markets/create_onchain
   rm -rf fronted/app/api/admin/markets/settle_onchain
   # ... 删除23+个文件
   ```

**验收标准**:
```bash
# 1. 前端编译成功
cd fronted
npm run build

# 2. 启动前端
npm run dev

# 3. 测试管理端
# 打开 http://localhost:3000/admin/markets
# 创建市场,观察网络请求直达后端:
# http://localhost:8080/api/v1/admin/onchain/markets/create
```

---

### Phase 3: 环境变量迁移 (0.5天)

**目标**: 私钥从前端迁移到后端

**核心任务**:

**后端 `.env`**:
```bash
# 新增
ADMIN_PRIVATE_KEY=0x...  # 管理员私钥
RPC_URL=https://...
CONTRACT_ADDRESS=0x...
FRONTEND_URL=http://localhost:3000  # CORS
```

**前端 `.env.local`**:
```bash
# 删除
❌ MARKET_OWNER_PRIVATE_KEY
❌ OWNER_PRIVATE_KEY

# 保留
✅ NEXT_PUBLIC_API_URL=http://localhost:8080
✅ NEXT_PUBLIC_CONTRACT_ADDRESS=0x...  # C端读取合约
```

**验收标准**:
```bash
# 搜索前端代码,确认无私钥
cd fronted
grep -r "ADMIN_PRIVATE_KEY" .  # 应该无结果
grep -r "MARKET_OWNER_PRIVATE_KEY" .  # 应该无结果
```

---

### Phase 4: 测试验证 (1-2天)

**功能测试**:
- ✅ 管理端创建市场(上链)
- ✅ 管理端结算市场
- ✅ C端用户下注(钱包签名)
- ✅ C端用户领取奖励

**安全审计**:
- ✅ 前端无私钥
- ✅ 后端私钥不在日志中
- ✅ 所有管理API需要JWT
- ✅ CORS仅允许信任域名

**性能测试**:
- ✅ API延迟对比(迁移前 vs 迁移后)
- ✅ 验证减少一次网络跳转

---

### Phase 5: 代码优化 (1天)

**清理工作**:
- 删除未使用的依赖 (viem/ethers for 管理端)
- 删除未使用的文件
- 代码格式化 (cargo fmt, npm run lint)
- 更新文档

---

## 🛠️ 开发环境准备

### 1. 克隆并切换分支

```bash
git checkout refactor/frontend-backend-separation
```

### 2. 安装依赖

```bash
# 后端
cd kmarket-backend
cargo build

# 前端
cd fronted
npm install
```

### 3. 配置环境变量

```bash
# 后端
cp kmarket-backend/.env.example kmarket-backend/.env
# 编辑 .env,填入真实配置

# 前端
cp fronted/.env.example fronted/.env.local
# 编辑 .env.local,填入真实配置
```

### 4. 启动服务

```bash
# 终端1: 启动后端
cd kmarket-backend
cargo run

# 终端2: 启动前端
cd fronted
npm run dev
```

---

## 📋 每日工作流

### Day 1-2: Phase 1

```bash
# 1. 打开检查清单
code PHASE-CHECKLIST.md

# 2. 完成Phase 1任务
# 按照检查清单逐项完成

# 3. 提交代码
git add .
git commit -m "feat: Phase 1 - 后端合约API完善"
git push origin refactor/frontend-backend-separation
```

### Day 3-4: Phase 2

```bash
# 1. 继续检查清单
# 完成Phase 2任务

# 2. 提交代码
git add .
git commit -m "feat: Phase 2 - 前端API清理"
git push
```

### Day 5: Phase 3

```bash
# 1. 完成Phase 3任务
# 2. 提交代码
git commit -m "feat: Phase 3 - 环境变量迁移"
git push
```

### Day 6-7: Phase 4

```bash
# 测试所有功能
# 记录问题并修复
git commit -m "test: Phase 4 - 测试验证"
git push
```

### Day 8: Phase 5

```bash
# 代码优化和文档更新
git commit -m "chore: Phase 5 - 代码优化"
git push
```

---

## ⚠️ 常见问题

### Q1: CORS错误怎么办?

**症状**: 浏览器控制台显示 `CORS policy: No 'Access-Control-Allow-Origin'`

**解决**:
1. 检查后端 `FRONTEND_URL` 环境变量
2. 检查 `src/main.rs` 的CORS配置
3. 确认 `allowed_origin` 包含前端地址

### Q2: JWT验证失败怎么办?

**症状**: 管理端API返回401

**解决**:
1. 检查管理端登录是否成功
2. 检查cookie中是否有 `admin_token`
3. 检查后端JWT_SECRET配置

### Q3: 合约调用失败怎么办?

**症状**: 后端返回 "Transaction failed"

**解决**:
1. 检查 `ADMIN_PRIVATE_KEY` 是否正确
2. 检查账户余额是否足够Gas
3. 检查 `RPC_URL` 是否可用
4. 检查 `CONTRACT_ADDRESS` 是否正确

---

## 🆘 紧急回滚

如果重构出现严重问题,执行回滚:

```bash
# 1. 切换回main分支
git checkout main

# 2. 重新部署旧版本
# 前端和后端使用main分支代码

# 3. 验证功能正常
```

---

## 📞 获取帮助

- **完整计划**: [REFACTOR-PLAN.md](./REFACTOR-PLAN.md)
- **详细检查清单**: [PHASE-CHECKLIST.md](./PHASE-CHECKLIST.md)
- **技术支持**: [联系开发团队]

---

## 🎉 开始重构

```bash
# 1. 切换到重构分支
git checkout refactor/frontend-backend-separation

# 2. 打开检查清单
code PHASE-CHECKLIST.md

# 3. 开始Phase 1
cd kmarket-backend
# 按照PHASE-CHECKLIST.md中的Phase 1任务开始编码
```

**祝重构顺利! 🚀**
