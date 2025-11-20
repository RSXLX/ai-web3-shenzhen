# ✅ 前后端分离重构 - 分阶段检查清单

> **分支**: `refactor/frontend-backend-separation`
> **完整计划**: 参见 [REFACTOR-PLAN.md](./REFACTOR-PLAN.md)

---

## 📋 使用说明

每完成一个任务,在 `[ ]` 中打 `✅`:
- `[ ]` - 待完成
- `[✅]` - 已完成
- `[❌]` - 失败/阻塞
- `[⏸️]` - 暂停/待定

---

## 🎯 Phase 1: 后端API完善 (2-3天)

### 1.1 扩展合约ABI定义

**文件**: `kmarket-backend/src/onchain/eth.rs`

- [ ] 添加 `createMarket` 函数到 `abigen!` 宏
- [ ] 添加 `updateMarketStatus` 函数
- [ ] 添加 `cancelMarket` 函数
- [ ] 添加 `withdrawPlatformFee` 函数
- [ ] 验证ABI语法正确性
- [ ] 编译通过: `cargo build`

### 1.2 实现合约操作方法

**文件**: `kmarket-backend/src/onchain/eth.rs`

- [ ] 实现 `EthSettlementService::create_market()`
  - [ ] 参数验证
  - [ ] Gas配置
  - [ ] 交易发送
  - [ ] 事件解析(获取marketId)
  - [ ] 错误处理
- [ ] 实现 `EthSettlementService::update_market_status()`
  - [ ] 状态枚举定义
  - [ ] 交易发送
  - [ ] 错误处理
- [ ] 实现 `EthSettlementService::cancel_market()`
  - [ ] 交易发送
  - [ ] 错误处理
- [ ] 实现 `EthSettlementService::withdraw_platform_fee()`
  - [ ] 交易发送
  - [ ] 错误处理
- [ ] 添加 `MarketStatus` 枚举
- [ ] 添加 `CreateMarketReceipt` 结构体
- [ ] 编译通过: `cargo build`

### 1.3 创建管理端合约路由

**文件**: `kmarket-backend/src/routes/admin_onchain.rs` (新建)

- [ ] 实现 `create_market_onchain()` 路由处理器
  - [ ] 管理员身份验证
  - [ ] 参数验证
  - [ ] 调用合约服务
  - [ ] 保存到数据库
  - [ ] 审计日志记录
  - [ ] 错误处理
- [ ] 实现 `update_market_status_onchain()` 路由处理器
  - [ ] 管理员身份验证
  - [ ] 从数据库获取market_id
  - [ ] 调用合约服务
  - [ ] 更新数据库
  - [ ] 审计日志记录
- [ ] 实现 `cancel_market_onchain()` 路由处理器
  - [ ] 管理员身份验证
  - [ ] 调用合约服务
  - [ ] 更新数据库
  - [ ] 审计日志记录
- [ ] 实现 `withdraw_platform_fee_onchain()` 路由处理器
  - [ ] 管理员身份验证
  - [ ] 调用合约服务
  - [ ] 审计日志记录
- [ ] 编译通过: `cargo build`

### 1.4 注册路由

**文件**: `kmarket-backend/src/routes/mod.rs`

- [ ] 添加 `pub mod admin_onchain;`
- [ ] 注册 `POST /api/v1/admin/onchain/markets/create`
- [ ] 注册 `PUT /api/v1/admin/onchain/markets/{id}/status`
- [ ] 注册 `POST /api/v1/admin/onchain/markets/{id}/cancel`
- [ ] 注册 `POST /api/v1/admin/onchain/markets/{id}/withdraw-fee`
- [ ] 编译通过: `cargo build`

### 1.5 添加CORS支持

**文件**: `kmarket-backend/Cargo.toml`

- [ ] 添加依赖: `actix-cors = "0.7"`
- [ ] 运行: `cargo update`

**文件**: `kmarket-backend/src/main.rs`

- [ ] 导入 `use actix_cors::Cors;`
- [ ] 导入 `use actix_web::http::header;`
- [ ] 配置CORS中间件
  - [ ] `allowed_origin` (从环境变量)
  - [ ] `allowed_methods`
  - [ ] `allowed_headers`
  - [ ] `supports_credentials()`
  - [ ] `max_age(3600)`
- [ ] 添加到 `App::new().wrap(cors)`
- [ ] 编译通过: `cargo build --release`

### 1.6 Phase 1 验收测试

**编译与启动:**
- [ ] `cargo build --release` 成功
- [ ] `cargo test` 通过(如有测试)
- [ ] 后端启动成功: `./target/release/kmarket-backend`
- [ ] 监听端口8080

**API测试 (使用Postman/curl):**
- [ ] 测试 `POST /api/v1/admin/onchain/markets/create`
  - [ ] 无token返回401
  - [ ] 有效token返回200
  - [ ] 返回 `txHash`, `marketId`, `blockNumber`
- [ ] 测试 `PUT /api/v1/admin/onchain/markets/{id}/status`
  - [ ] 返回200和交易哈希
- [ ] 测试 `POST /api/v1/admin/onchain/markets/{id}/cancel`
  - [ ] 返回200和交易哈希
- [ ] 测试 `POST /api/v1/admin/onchain/markets/{id}/withdraw-fee`
  - [ ] 返回200和交易哈希

**CORS测试:**
- [ ] 前端可以跨域请求后端API
- [ ] OPTIONS预检请求返回正确

**提交代码:**
- [ ] Git提交: `git commit -m "feat: Phase 1 - 后端合约API完善"`

---

## 🎯 Phase 2: 前端API清理 (1-2天)

### 2.1 创建统一API客户端

**文件**: `fronted/lib/api/client.ts` (新建)

- [ ] 实现 `ApiClient` 类
  - [ ] `baseURL` 配置
  - [ ] `request()` 方法
  - [ ] Token处理(从cookie)
  - [ ] 错误处理
- [ ] 实现 `get()` 方法
- [ ] 实现 `post()` 方法
- [ ] 实现 `put()` 方法
- [ ] 实现 `delete()` 方法
- [ ] 导出 `apiClient` 实例

**文件**: `fronted/lib/api/admin.ts` (新建)

- [ ] 实现 `adminApi.markets.list()`
- [ ] 实现 `adminApi.markets.create()`
- [ ] 实现 `adminApi.markets.update()`
- [ ] 实现 `adminApi.markets.onchain.create()`
- [ ] 实现 `adminApi.markets.onchain.updateStatus()`
- [ ] 实现 `adminApi.markets.onchain.cancel()`
- [ ] 实现 `adminApi.markets.onchain.settle()`
- [ ] 实现 `adminApi.markets.onchain.withdrawFee()`
- [ ] 实现 `adminApi.orders.list()`
- [ ] 实现 `adminApi.users.list()`

**文件**: `fronted/lib/api/types.ts` (新建)

- [ ] 定义 `ApiResponse<T>` 接口
- [ ] 定义 `OnchainTxResponse` 接口
- [ ] 定义 `Market` 接口
- [ ] 定义 `CreateMarketPayload` 接口
- [ ] 定义 `UpdateMarketPayload` 接口

**文件**: `fronted/lib/api/index.ts` (新建)

- [ ] 导出 `apiClient`
- [ ] 导出 `adminApi`
- [ ] 导出所有类型

### 2.2 替换前端API调用

**文件**: `fronted/app/admin/markets/page.tsx`

- [ ] 导入 `import { adminApi } from '@/lib/api';`
- [ ] 替换创建市场调用为 `adminApi.markets.onchain.create()`
- [ ] 替换更新状态调用为 `adminApi.markets.onchain.updateStatus()`
- [ ] 替换取消市场调用为 `adminApi.markets.onchain.cancel()`
- [ ] 替换结算市场调用为 `adminApi.markets.onchain.settle()`
- [ ] 替换提取费用调用为 `adminApi.markets.onchain.withdrawFee()`
- [ ] 替换市场列表调用为 `adminApi.markets.list()`
- [ ] 测试所有功能正常

**其他管理端页面:**
- [ ] `app/admin/orders/page.tsx` 替换API调用
- [ ] `app/admin/users/page.tsx` 替换API调用
- [ ] (根据实际情况添加其他页面)

### 2.3 删除前端API Routes

**删除合约相关API:**
- [ ] `app/api/admin/markets/create_onchain/route.ts`
- [ ] `app/api/admin/markets/settle_onchain/route.ts`
- [ ] `app/api/admin/markets/update_status_onchain/route.ts`
- [ ] `app/api/admin/markets/withdraw_fee_onchain/route.ts`
- [ ] `app/api/admin/markets/[id]/bind_onchain/route.ts`

**删除简单代理API:**
- [ ] `app/api/admin/markets/route.ts`
- [ ] `app/api/admin/orders/route.ts`
- [ ] `app/api/admin/users/route.ts`
- [ ] (根据实际情况删除其他代理API)

**统计删除数量:**
- [ ] 记录删除的API Routes数量: _____ 个

### 2.4 Phase 2 验收测试

**编译与启动:**
- [ ] `npm run build` 成功
- [ ] `npm run dev` 启动成功
- [ ] 浏览器控制台无错误

**功能测试:**
- [ ] 管理端登录成功
- [ ] 市场列表加载正常
- [ ] 创建市场(上链)成功
  - [ ] 网络请求直达后端: `http://localhost:8080/api/v1/admin/onchain/markets/create`
  - [ ] 返回交易哈希
- [ ] 更新市场状态成功
- [ ] 取消市场成功
- [ ] 结算市场成功
- [ ] 提取平台费用成功

**CORS测试:**
- [ ] 浏览器控制台无CORS错误
- [ ] 跨域请求成功

**提交代码:**
- [ ] Git提交: `git commit -m "feat: Phase 2 - 前端API清理,删除___个API Routes"`

---

## 🎯 Phase 3: 环境变量迁移 (0.5天)

### 3.1 后端环境变量配置

**文件**: `kmarket-backend/.env`

- [ ] 添加 `ADMIN_PRIVATE_KEY=0x...`
- [ ] 添加 `RPC_URL=https://...`
- [ ] 添加 `CHAIN_ID=97`
- [ ] 添加 `CONTRACT_ADDRESS=0x...`
- [ ] 添加 `MAX_GAS_PRICE=20000000000`
- [ ] 添加 `GAS_LIMIT=500000`
- [ ] 添加 `ONCHAIN_ETH_ENABLED=true`
- [ ] 添加 `FRONTEND_URL=http://localhost:3000`

### 3.2 前端环境变量清理

**文件**: `fronted/.env.local`

- [ ] 删除 `MARKET_OWNER_PRIVATE_KEY`
- [ ] 删除 `OWNER_PRIVATE_KEY`
- [ ] 重命名 `NEXT_PUBLIC_BACKEND_URL` → `NEXT_PUBLIC_API_URL`
- [ ] 保留 `NEXT_PUBLIC_CONTRACT_ADDRESS` (C端读取合约用)
- [ ] 保留 `NEXT_PUBLIC_CHAIN_ID`
- [ ] 保留 `NEXT_PUBLIC_RPC_URL` (C端读取合约用)

### 3.3 更新部署文档

**文件**: `kmarket-backend/BACKEND-DEPLOYMENT.md`

- [ ] 更新环境变量说明
- [ ] 标注 `ADMIN_PRIVATE_KEY` 为必需
- [ ] 添加安全提示

**文件**: `fronted/FRONTEND-DEPLOYMENT.md`

- [ ] 更新环境变量说明
- [ ] 移除私钥相关配置
- [ ] 添加 `NEXT_PUBLIC_API_URL` 说明

### 3.4 验证 .gitignore

**文件**: `.gitignore`

- [ ] 包含 `.env`
- [ ] 包含 `.env.local`
- [ ] 包含 `*.env`

### 3.5 Phase 3 验收测试

**安全检查:**
- [ ] 前端代码中搜索 `ADMIN_PRIVATE_KEY`: 无结果
- [ ] 前端代码中搜索 `MARKET_OWNER_PRIVATE_KEY`: 无结果
- [ ] 前端代码中搜索 `OWNER_PRIVATE_KEY`: 无结果
- [ ] 后端 `.env` 文件未提交到git

**功能测试:**
- [ ] 后端使用新环境变量启动成功
- [ ] 前端使用新环境变量启动成功
- [ ] 合约操作正常(使用后端私钥)

**提交代码:**
- [ ] Git提交: `git commit -m "feat: Phase 3 - 环境变量迁移,私钥后端化"`

---

## 🎯 Phase 4: 测试验证 (1-2天)

### 4.1 功能测试

**管理端测试:**
- [ ] 登录功能
- [ ] 市场列表查询
- [ ] 创建市场(数据库)
- [ ] 创建市场(上链)
  - [ ] 验证交易哈希
  - [ ] 验证区块链上的市场ID
- [ ] 更新市场状态(上链)
  - [ ] 验证交易哈希
  - [ ] 验证状态更新
- [ ] 取消市场(上链)
  - [ ] 验证交易哈希
  - [ ] 验证状态为cancelled
- [ ] 结算市场(上链)
  - [ ] 验证交易哈希
  - [ ] 验证winning_option
  - [ ] 验证订单结算
- [ ] 提取平台费用(上链)
  - [ ] 验证交易哈希
- [ ] 订单列表查询
- [ ] 用户列表查询

**C端测试:**
- [ ] 市场列表查询
- [ ] 市场详情查看
- [ ] 用户下注(钱包签名)
  - [ ] 验证钱包弹窗
  - [ ] 验证交易成功
- [ ] 领取奖励(钱包签名)
  - [ ] 验证钱包弹窗
  - [ ] 验证领取成功

### 4.2 安全审计

**代码审计:**
- [ ] 前端代码无管理员私钥
- [ ] 后端私钥不出现在日志中
- [ ] 所有 `/api/v1/admin/*` 路由需要JWT
- [ ] JWT验证逻辑正确
- [ ] CORS配置安全(仅允许信任域名)

**权限审计:**
- [ ] 管理端合约操作使用后端私钥
- [ ] C端用户操作使用用户钱包
- [ ] 普通用户无法访问管理端API

**审计日志:**
- [ ] 创建市场有审计日志
- [ ] 更新状态有审计日志
- [ ] 取消市场有审计日志
- [ ] 结算市场有审计日志
- [ ] 提取费用有审计日志

### 4.3 性能测试

**网络性能:**
- [ ] 测量API请求延迟(迁移前)
- [ ] 测量API请求延迟(迁移后)
- [ ] 对比结果: 减少 _____ ms

**前端性能:**
- [ ] 测量前端包大小(迁移前)
- [ ] 测量前端包大小(迁移后)
- [ ] 对比结果: 减少 _____ KB

### 4.4 边界测试

**错误处理:**
- [ ] 无token访问管理端API返回401
- [ ] 无效token返回401
- [ ] 参数错误返回400
- [ ] 市场不存在返回404
- [ ] Gas不足返回错误信息
- [ ] 合约revert返回错误信息

**并发测试:**
- [ ] 同时创建多个市场
- [ ] 同时多个用户下注
- [ ] 服务器不崩溃

### 4.5 Phase 4 验收测试

**所有测试通过:**
- [ ] 功能测试 100% 通过
- [ ] 安全审计 0 高危问题
- [ ] 性能测试 不低于迁移前

**问题记录:**
- [ ] 记录所有发现的问题
- [ ] 标注严重程度
- [ ] 修复所有高危问题

**提交代码:**
- [ ] Git提交: `git commit -m "test: Phase 4 - 完成测试验证"`

---

## 🎯 Phase 5: 代码优化 (1天)

### 5.1 前端清理

**删除未使用的依赖:**
- [ ] 检查是否可以删除 `viem` (管理端不再需要)
- [ ] 检查是否可以删除 `ethers` (管理端不再需要)
- [ ] 运行 `npm uninstall [package]`
- [ ] 运行 `npm install` 清理lock文件

**删除未使用的文件:**
- [ ] `lib/contract-admin.ts` (管理端合约操作)
- [ ] `scripts/create-market.ts` (合约操作脚本)
- [ ] 其他未使用的合约相关文件

**代码规范:**
- [ ] 运行 ESLint: `npm run lint`
- [ ] 修复所有lint错误
- [ ] 运行 Prettier: `npm run format`

### 5.2 后端优化

**创建统一错误处理:**
- [ ] 新建 `src/onchain/errors.rs`
- [ ] 定义 `ContractError` 枚举
- [ ] 在合约服务中使用统一错误

**统一交易回执:**
- [ ] 定义 `TxReceipt` 结构体
- [ ] 所有合约操作返回统一格式

**代码规范:**
- [ ] 运行 `cargo fmt`
- [ ] 运行 `cargo clippy`
- [ ] 修复所有clippy警告

### 5.3 文档更新

**根目录文档:**
- [ ] 更新 `README.md`
  - [ ] 更新架构说明
  - [ ] 更新部署说明
- [ ] 创建/更新 `ARCHITECTURE.md`
  - [ ] 添加架构图
  - [ ] 说明前后端职责
- [ ] 创建/更新 `API.md`
  - [ ] 列出所有后端API
  - [ ] 添加请求/响应示例

**后端文档:**
- [ ] 更新 `kmarket-backend/README.md`
- [ ] 更新 `kmarket-backend/BACKEND-DEPLOYMENT.md`
  - [ ] 环境变量说明
  - [ ] 部署步骤

**前端文档:**
- [ ] 更新 `fronted/README.md`
- [ ] 更新 `fronted/FRONTEND-DEPLOYMENT.md`
  - [ ] 环境变量说明
  - [ ] 构建部署步骤

### 5.4 Phase 5 验收测试

**代码质量:**
- [ ] 前端ESLint 0 错误
- [ ] 后端Clippy 0 警告
- [ ] 所有代码格式化

**文档完整:**
- [ ] `README.md` 准确
- [ ] `ARCHITECTURE.md` 清晰
- [ ] `API.md` 完整
- [ ] 部署文档齐全

**提交代码:**
- [ ] Git提交: `git commit -m "chore: Phase 5 - 代码优化和文档更新"`

---

## 🚀 上线准备

### 生产环境配置

**后端配置:**
- [ ] 生产数据库 `DATABASE_URL`
- [ ] 生产合约地址 `CONTRACT_ADDRESS`
- [ ] 生产RPC节点 `RPC_URL`
- [ ] 生产管理员私钥 `ADMIN_PRIVATE_KEY` (安全存储)
- [ ] 生产前端URL `FRONTEND_URL`
- [ ] JWT密钥 `JWT_SECRET`

**前端配置:**
- [ ] 生产后端API `NEXT_PUBLIC_API_URL`
- [ ] 生产合约地址 `NEXT_PUBLIC_CONTRACT_ADDRESS`
- [ ] 生产RPC节点 `NEXT_PUBLIC_RPC_URL`

### 部署前检查

**代码审查:**
- [ ] Code Review完成
- [ ] 所有Phase验收通过
- [ ] 无已知高危问题

**基础设施:**
- [ ] 数据库备份完成
- [ ] 回滚方案准备完成
- [ ] 监控告警配置完成
- [ ] 日志收集配置完成

**性能优化:**
- [ ] 数据库索引优化
- [ ] 前端资源压缩
- [ ] CDN配置(如需要)

### 上线步骤

**灰度发布(推荐):**
- [ ] 1. 部署后端到灰度环境
- [ ] 2. 验证后端API正常
- [ ] 3. 部署前端到灰度环境
- [ ] 4. 验证前端功能正常
- [ ] 5. 灰度流量10%运行1小时
- [ ] 6. 灰度流量50%运行2小时
- [ ] 7. 全量发布

**直接上线:**
- [ ] 1. 停止前端服务
- [ ] 2. 部署后端
- [ ] 3. 验证后端健康检查
- [ ] 4. 部署前端
- [ ] 5. 验证前端访问正常
- [ ] 6. 监控观察30分钟

### 上线后验证

**功能验证:**
- [ ] 管理端登录
- [ ] 创建市场(上链)
- [ ] 用户下注
- [ ] 所有核心功能正常

**监控检查:**
- [ ] CPU使用率正常
- [ ] 内存使用率正常
- [ ] API响应时间正常
- [ ] 错误率低于阈值

**回滚准备:**
- [ ] 如发现严重问题,执行回滚
- [ ] 回滚脚本准备完成

---

## 📊 重构成果统计

**代码变化:**
- 新增文件: _____ 个
- 删除文件: _____ 个 (目标: 删除23+个API Routes)
- 修改文件: _____ 个

**架构改进:**
- 前端API Routes: 50个 → _____ 个
- 请求链路: 3跳 → 2跳
- 私钥位置: 前端环境变量 → 后端环境变量

**性能提升:**
- API延迟减少: _____ ms
- 前端包大小减少: _____ KB

**安全提升:**
- 管理员私钥隔离: ✅
- 所有管理API需要JWT: ✅
- CORS配置安全: ✅

---

## 🎉 完成庆祝

全部Phase完成后:

- [ ] ✅ 团队庆祝
- [ ] ✅ 总结分享
- [ ] ✅ 归档文档
- [ ] ✅ 关闭重构分支

---

**Last Updated**: 2025-11-20
**Branch**: `refactor/frontend-backend-separation`
