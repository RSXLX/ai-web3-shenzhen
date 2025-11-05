# KMarket BSC预测市场 - 开发任务清单

> **Development TODO Lists**
> **版本**: v1.0
> **创建日期**: 2025-01-05
> **项目阶段**: Phase 1准备启动

---

## 📋 目录

- [合约端任务清单](#一合约端任务清单)
  - [Phase 1: 虚拟杠杆](#phase-1虚拟杠杆10周)
  - [Phase 2: 真实杠杆](#phase-2真实杠杆14周条件触发)
- [后端任务清单](#二后端任务清单)
  - [Phase 1: 基础服务](#phase-1基础服务10周)
  - [Phase 2: 清算系统](#phase-2清算系统14周条件触发)
- [前端任务清单](#三前端任务清单)
  - [Phase 1: 虚拟杠杆UI](#phase-1虚拟杠杆ui10周)
  - [Phase 2: 混合模式UI](#phase-2混合模式ui14周条件触发)

---

## 一、合约端任务清单

### Phase 1：虚拟杠杆（10周）

#### Week 1-2: 核心合约开发

**P0 - VirtualLeverageV1.sol 主合约**

- [ ] **任务1.1**: 创建合约基础结构
  - 优先级: P0
  - 工作量: 2天
  - 交付物: 合约框架代码
  - 依赖: 无
  - 验收标准:
    - ✅ 继承OpenZeppelin Initializable, UUPSUpgradeable
    - ✅ 定义VirtualLeverageOrder结构体
    - ✅ 定义MarketStats结构体
    - ✅ 基础存储变量声明（predictionMarket, kmarkToken）

- [ ] **任务1.2**: 实现placeLeverageBet()函数
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 虚拟杠杆下注功能
  - 依赖: 任务1.1
  - 验收标准:
    - ✅ 验证杠杆范围（1x-5x）
    - ✅ 转移真实金额（kmarkToken.transferFrom）
    - ✅ 计算有效金额（actualAmount × leverage）
    - ✅ 更新MarketStats（actualPoolA/B, effectivePoolA/B）
    - ✅ 记录VirtualLeverageOrder
    - ✅ 触发LeverageBetPlaced事件
  - 核心代码:
    ```solidity
    function placeLeverageBet(
        uint256 marketId,
        uint256 amount,
        uint8 leverage,  // 1x-5x
        uint8 option
    ) external returns (uint256 orderId)
    ```

- [ ] **任务1.3**: 实现claimReward()函数
  - 优先级: P0
  - 工作量: 4天
  - 交付物: 收益结算功能
  - 依赖: 任务1.2
  - 验收标准:
    - ✅ 验证市场已结算
    - ✅ 验证用户是获胜方
    - ✅ 计算基础赔付（effectiveAmount × actualPoolAfterFee / totalWinningEffective）
    - ✅ 实现最低赔付保证（max(basePayout, actualAmount)）
    - ✅ 转移赔付金额
    - ✅ 触发RewardClaimed事件
    - ✅ 防止重复领取（标记订单状态）
  - 核心代码:
    ```solidity
    function claimReward(uint256 orderId) external {
        uint256 basePayout = (order.effectiveAmount * actualPoolAfterFee)
                           / totalWinningEffective;
        uint256 finalPayout = max(basePayout, order.actualAmount);
    }
    ```

- [ ] **任务1.4**: 实现checkLeverageImbalance()风险监控
  - 优先级: P1
  - 工作量: 2天
  - 交付物: 杠杆不平衡预警
  - 依赖: 任务1.2
  - 验收标准:
    - ✅ 计算A方有效投注占比
    - ✅ 触发阈值：>70% 或 <30%
    - ✅ 设置riskWarning标志
    - ✅ 触发RiskWarning事件
  - 核心代码:
    ```solidity
    function checkLeverageImbalance(uint256 marketId) internal {
        uint256 imbalanceA = (stats.effectivePoolA * 10000) / totalEffective;
        if (imbalanceA > 7000 || imbalanceA < 3000) {
            stats.riskWarning = true;
        }
    }
    ```

- [ ] **任务1.5**: 实现查询函数
  - 优先级: P1
  - 工作量: 1天
  - 交付物: 数据查询接口
  - 依赖: 任务1.1
  - 验收标准:
    - ✅ getOrder(orderId) - 查询订单详情
    - ✅ getMarketStats(marketId) - 查询市场统计
    - ✅ getUserOrders(user) - 查询用户订单列表
    - ✅ calculatePotentialPayout(orderId) - 预计收益计算

#### Week 2: 透明代理集成

- [ ] **任务2.1**: 集成OpenZeppelin透明代理
  - 优先级: P0
  - 工作量: 2天
  - 交付物: 可升级合约架构
  - 依赖: 任务1.5
  - 验收标准:
    - ✅ 部署TransparentUpgradeableProxy
    - ✅ 配置ProxyAdmin
    - ✅ 实现initialize()函数（替代constructor）
    - ✅ 验证存储布局兼容性
  - 部署脚本:
    ```javascript
    const { deployProxy } = require('@openzeppelin/hardhat-upgrades');
    const VirtualLeverageV1 = await deployProxy(VirtualLeverageV1Factory, [
        predictionMarketAddress,
        kmarkTokenAddress
    ]);
    ```

- [ ] **任务2.2**: 实现_authorizeUpgrade()
  - 优先级: P0
  - 工作量: 1天
  - 交付物: 升级权限控制
  - 依赖: 任务2.1
  - 验收标准:
    - ✅ 只有ProxyAdmin可以升级
    - ✅ 集成多签钱包验证（生产环境）
  - 核心代码:
    ```solidity
    function _authorizeUpgrade(address newImplementation)
        internal
        override
        onlyOwner
    {}
    ```

#### Week 3: 单元测试

- [ ] **任务3.1**: 下注功能测试
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 测试用例覆盖
  - 依赖: 任务1.2
  - 验收标准:
    - ✅ 正常下注流程（1x/3x/5x杠杆）
    - ✅ 边界测试（0x杠杆、6x杠杆）
    - ✅ 余额不足测试
    - ✅ 市场状态验证（关闭/已结算）
    - ✅ Gas费用测试（<150,000 gas）

- [ ] **任务3.2**: 结算功能测试
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 结算测试覆盖
  - 依赖: 任务1.3
  - 验收标准:
    - ✅ 基础赔付计算正确性
    - ✅ 最低赔付保证验证（获胜方不亏损）
    - ✅ 高杠杆场景测试（5x vs 1x）
    - ✅ 极端不平衡场景（90% vs 10%）
    - ✅ 重复领取防御测试

- [ ] **任务3.3**: 风险监控测试
  - 优先级: P1
  - 工作量: 2天
  - 交付物: 监控测试覆盖
  - 依赖: 任务1.4
  - 验收标准:
    - ✅ 正常比例（50-50）不触发警告
    - ✅ 70-30触发警告
    - ✅ 90-10触发警告
    - ✅ 事件正确触发

#### Week 4: 集成测试

- [ ] **任务4.1**: 端到端场景测试
  - 优先级: P0
  - 工作量: 3天
  - 交付物: E2E测试套件
  - 依赖: 任务3.3
  - 验收标准:
    - ✅ 完整用户流程（授权→下注→结算→领取）
    - ✅ 多用户并发下注
    - ✅ 混合杠杆场景（1x/3x/5x同时存在）
    - ✅ 市场生命周期（创建→下注→结算→归档）

- [ ] **任务4.2**: 透明代理升级测试
  - 优先级: P0
  - 工作量: 2天
  - 交付物: 升级流程验证
  - 依赖: 任务2.2
  - 验收标准:
    - ✅ 部署V1 → 升级到V2（模拟）
    - ✅ 历史数据完整保留
    - ✅ 用户授权保留
    - ✅ 合约地址不变

#### Week 5: 测试网部署

- [ ] **任务5.1**: BSC Testnet部署
  - 优先级: P0
  - 工作量: 2天
  - 交付物: 测试网合约地址
  - 依赖: 任务4.2
  - 验收标准:
    - ✅ VirtualLeverageV1部署成功
    - ✅ 透明代理配置正确
    - ✅ BSCScan验证通过
    - ✅ 前端可连接测试

- [ ] **任务5.2**: 测试网数据初始化
  - 优先级: P1
  - 工作量: 1天
  - 交付物: 测试数据集
  - 依赖: 任务5.1
  - 验收标准:
    - ✅ 创建5个测试市场
    - ✅ 配置测试KMARK代币（Faucet）
    - ✅ 模拟多用户下注数据

#### Week 8: 安全审计准备

- [ ] **任务8.1**: 审计文档准备
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 审计资料包
  - 依赖: 任务5.2
  - 验收标准:
    - ✅ 合约代码注释完整
    - ✅ 架构设计文档
    - ✅ 测试报告（覆盖率>90%）
    - ✅ 已知风险清单

- [ ] **任务8.2**: 审计配合与沟通
  - 优先级: P0
  - 工作量: 5天
  - 交付物: 审计问题响应
  - 依赖: 任务8.1
  - 验收标准:
    - ✅ 回答审计方问题（<24小时响应）
    - ✅ 提供额外测试用例
    - ✅ 解释设计决策

#### Week 9: 审计修复

- [ ] **任务9.1**: 高危问题修复
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 修复代码
  - 依赖: 审计报告
  - 验收标准:
    - ✅ 所有Critical问题修复
    - ✅ 所有High问题修复
    - ✅ 回归测试通过

- [ ] **任务9.2**: 中低危问题修复
  - 优先级: P1
  - 工作量: 2天
  - 交付物: 优化代码
  - 依赖: 任务9.1
  - 验收标准:
    - ✅ Medium问题修复>80%
    - ✅ Gas优化建议实施

#### Week 10: 主网部署

- [ ] **任务10.1**: BSC Mainnet部署
  - 优先级: P0
  - 工作量: 1天
  - 交付物: 生产环境合约
  - 依赖: 任务9.2
  - 验收标准:
    - ✅ 主网合约部署成功
    - ✅ 代理配置多签钱包
    - ✅ BSCScan验证通过
    - ✅ 监控告警配置

- [ ] **任务10.2**: 上线验证
  - 优先级: P0
  - 工作量: 1天
  - 交付物: 上线检查清单
  - 依赖: 任务10.1
  - 验收标准:
    - ✅ 合约功能烟雾测试
    - ✅ 前端交互正常
    - ✅ 事件监听正常
    - ✅ 备份方案就绪

---

### Phase 2：真实杠杆（14周，条件触发）

#### Week 1-2: 流动性池合约

- [ ] **任务P2.1**: LeverageLiquidityPool.sol开发
  - 优先级: P0
  - 工作量: 5天
  - 交付物: 流动性池合约
  - 依赖: Phase 1完成 + Week 10评估达标
  - 验收标准:
    - ✅ deposit()函数（LP存入KMARK）
    - ✅ withdraw()函数（LP提取本金+收益）
    - ✅ borrow()函数（授权合约借款）
    - ✅ repay()函数（归还本金+利息）
    - ✅ 动态利率计算（基于使用率）
  - 核心代码:
    ```solidity
    function deposit(uint256 amount) external returns (uint256 shares);
    function withdraw(uint256 shares) external returns (uint256 amount);
    function borrow(uint256 amount) external onlyAuthorized;
    ```

- [ ] **任务P2.2**: 利息计算引擎
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 利率算法
  - 依赖: 任务P2.1
  - 验收标准:
    - ✅ 基础利率：5% APR
    - ✅ 动态利率：baseRate + (utilization × 10%)
    - ✅ 利息复利计算（按区块累积）
    - ✅ 实时利息查询接口
  - 核心代码:
    ```solidity
    function calculateInterestRate() public view returns (uint256) {
        uint256 utilization = (totalBorrowed * 10000) / totalLiquidity;
        return baseInterestRate + (utilization * 10 / 10000);
    }
    ```

#### Week 3-4: VirtualLeverageV2.sol开发

- [ ] **任务P2.3**: placeRealLeverageBet()函数
  - 优先级: P0
  - 工作量: 4天
  - 交付物: 真实杠杆下注
  - 依赖: 任务P2.2
  - 验收标准:
    - ✅ 验证杠杆范围（2x-10x）
    - ✅ 从流动性池借款
    - ✅ 计算总投注（collateral + borrowAmount）
    - ✅ 记录RealLeverageOrder
    - ✅ 启动清算监控
  - 核心代码:
    ```solidity
    function placeRealLeverageBet(
        uint256 marketId,
        uint256 collateral,
        uint256 leverage,
        uint8 option
    ) external returns (uint256 realOrderId)
    ```

- [ ] **任务P2.4**: checkLiquidation()清算检测
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 清算线计算
  - 依赖: 任务P2.3
  - 验收标准:
    - ✅ 清算线公式：(collateral × 110%) / positionSize
    - ✅ 实时赔率比较
    - ✅ 清算触发判断
  - 核心代码:
    ```solidity
    function checkLiquidation(uint256 orderId, uint256 currentOdds)
        public view returns (bool) {
        uint256 liquidationOdds = (order.collateral * 11000)
                                / (order.positionSize * 100);
        return currentOdds <= liquidationOdds;
    }
    ```

- [ ] **任务P2.5**: liquidate()清算执行
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 清算功能
  - 依赖: 任务P2.4
  - 验收标准:
    - ✅ 验证清算条件
    - ✅ 强制平仓
    - ✅ 归还流动性池借款
    - ✅ 清算费给LP池（5%）
    - ✅ 剩余返还用户
    - ✅ 触发Liquidation事件

#### Week 5: 存储兼容性验证

- [ ] **任务P2.6**: V1→V2存储布局检查
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 兼容性报告
  - 依赖: 任务P2.5
  - 验收标准:
    - ✅ V1变量完全保留（顺序不变）
    - ✅ V2变量只在末尾添加
    - ✅ OpenZeppelin验证工具通过
    - ✅ 升级模拟测试成功

#### Week 6: 清算系统（链下服务）

- [ ] **任务P2.7**: 清算监控Cron任务（见后端部分）

#### Week 7-8: 集成测试

- [ ] **任务P2.8**: 混合模式端到端测试
  - 优先级: P0
  - 工作量: 5天
  - 交付物: 完整测试套件
  - 依赖: 任务P2.6
  - 验收标准:
    - ✅ 虚拟杠杆（1x-5x）功能正常
    - ✅ 真实杠杆（2x-10x）功能正常
    - ✅ 流动性池存取正常
    - ✅ 清算流程正常
    - ✅ 双模式共存无冲突

#### Week 9: 测试网升级

- [ ] **任务P2.9**: Testnet升级演练
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 升级流程验证
  - 依赖: 任务P2.8
  - 验收标准:
    - ✅ V1合约升级到V2
    - ✅ 历史虚拟杠杆订单可查询
    - ✅ V1功能继续正常
    - ✅ V2新功能可用

#### Week 11-12: 安全审计

- [ ] **任务P2.10**: Phase 2增量审计
  - 优先级: P0
  - 工作量: 10天
  - 交付物: 审计报告
  - 依赖: 任务P2.9
  - 验收标准:
    - ✅ 流动性池安全审计
    - ✅ 真实杠杆逻辑审计
    - ✅ 清算机制审计
    - ✅ 升级兼容性审计

#### Week 13: 审计修复

- [ ] **任务P2.11**: Phase 2问题修复
  - 优先级: P0
  - 工作量: 5天
  - 交付物: 修复代码
  - 依赖: 审计报告
  - 验收标准:
    - ✅ 所有Critical/High问题修复
    - ✅ Medium问题修复>80%

#### Week 14: 主网升级

- [ ] **任务P2.12**: BSC Mainnet升级
  - 优先级: P0
  - 工作量: 2天
  - 交付物: 生产环境V2
  - 依赖: 任务P2.11
  - 验收标准:
    - ✅ 多签钱包批准升级
    - ✅ 合约无感知升级
    - ✅ 历史数据验证
    - ✅ 监控告警正常

---

## 二、后端任务清单

### Phase 1：基础服务（10周）

#### Week 1-2: 赔率计算引擎

- [ ] **任务B1.1**: AMM赔率算法实现
  - 优先级: P0
  - 工作量: 3天
  - 交付物: Rust赔率引擎
  - 依赖: 无
  - 验收标准:
    - ✅ 基于投注池比例计算赔率
    - ✅ 动态赔率更新（每笔下注后）
    - ✅ 赔率范围验证（1.01x - 100.0x）
    - ✅ 性能：<10ms计算延迟
  - 核心逻辑:
    ```rust
    fn calculate_odds(pool_a: u64, pool_b: u64) -> (f64, f64) {
        let total = pool_a + pool_b;
        let odds_a = (total as f64) / (pool_a as f64);
        let odds_b = (total as f64) / (pool_b as f64);
        (odds_a, odds_b)
    }
    ```

- [ ] **任务B1.2**: Redis缓存集成
  - 优先级: P0
  - 工作量: 2天
  - 交付物: 赔率缓存层
  - 依赖: 任务B1.1
  - 验收标准:
    - ✅ 赔率存储到Redis（market_id → odds）
    - ✅ TTL配置（5秒刷新）
    - ✅ 高并发读取（>10K QPS）
    - ✅ 失败回退到链上读取

#### Week 3-4: WebSocket实时推送

- [ ] **任务B1.3**: WebSocket服务器搭建
  - 优先级: P0
  - 工作量: 3天
  - 交付物: WS推送服务
  - 依赖: 任务B1.2
  - 验收标准:
    - ✅ Axum + tokio-tungstenite实现
    - ✅ 支持1000+并发连接
    - ✅ 心跳检测（30秒超时）
    - ✅ 断线重连机制
  - 核心代码:
    ```rust
    async fn handle_websocket(ws: WebSocket, state: AppState) {
        // 订阅赔率更新频道
        // 推送赔率变化到客户端
    }
    ```

- [ ] **任务B1.4**: 赔率推送逻辑
  - 优先级: P0
  - 工作量: 2天
  - 交付物: 推送机制
  - 依赖: 任务B1.3
  - 验收标准:
    - ✅ 用户订阅特定市场
    - ✅ 赔率变化>1%时推送
    - ✅ 延迟<100ms
    - ✅ 推送消息格式化（JSON）
  - 消息格式:
    ```json
    {
      "type": "odds_update",
      "market_id": 123,
      "odds_a": 1.85,
      "odds_b": 2.10,
      "timestamp": 1704416400
    }
    ```

#### Week 5-6: 区块链交互

- [ ] **任务B1.5**: Web3 Provider集成
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 链上数据读取
  - 依赖: 无
  - 验收标准:
    - ✅ ethers-rs集成BSC RPC
    - ✅ 读取合约事件（BetPlaced, MarketSettled）
    - ✅ 查询合约状态（订单、市场）
    - ✅ 连接池管理（10个并发连接）

- [ ] **任务B1.6**: 事件监听与同步
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 事件同步服务
  - 依赖: 任务B1.5
  - 验收标准:
    - ✅ 监听BetPlaced事件 → 更新投注池
    - ✅ 监听MarketSettled事件 → 停止赔率推送
    - ✅ 区块重组处理（6个确认）
    - ✅ 同步延迟<3秒

#### Week 7: 风险监控系统

- [ ] **任务B1.7**: 杠杆不平衡监控
  - 优先级: P1
  - 工作量: 3天
  - 交付物: 监控服务
  - 依赖: 任务B1.6
  - 验收标准:
    - ✅ 实时计算有效投注比例
    - ✅ 阈值告警（>70% 或 <30%）
    - ✅ Webhook通知运营团队
    - ✅ 监控仪表盘（Grafana）

- [ ] **任务B1.8**: Gas价格监控
  - 优先级: P2
  - 工作量: 2天
  - 交付物: Gas告警
  - 依赖: 任务B1.5
  - 验收标准:
    - ✅ 实时查询BSC Gas价格
    - ✅ 超过10 gwei触发告警
    - ✅ 建议用户延迟下注

#### Week 8-9: API开发

- [ ] **任务B1.9**: RESTful API实现
  - 优先级: P0
  - 工作量: 4天
  - 交付物: HTTP API服务
  - 依赖: 任务B1.6
  - 验收标准:
    - ✅ GET /markets - 查询市场列表
    - ✅ GET /markets/:id/odds - 查询当前赔率
    - ✅ GET /orders/:id - 查询订单详情
    - ✅ GET /users/:address/orders - 查询用户订单
    - ✅ POST /bet/simulate - 模拟下注收益
  - 性能要求:
    - ✅ 响应时间<50ms (P95)
    - ✅ 支持1000 QPS

#### Week 10: 部署与监控

- [ ] **任务B1.10**: 后端服务部署
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 生产环境服务
  - 依赖: 任务B1.9
  - 验收标准:
    - ✅ Docker容器化
    - ✅ Kubernetes编排（2副本）
    - ✅ Nginx负载均衡
    - ✅ 日志聚合（ELK）
    - ✅ 监控告警（Prometheus + Grafana）

---

### Phase 2：清算系统（14周，条件触发）

#### Week 6: 清算监控服务

- [ ] **任务B2.1**: 清算监控Cron任务
  - 优先级: P0
  - 工作量: 4天
  - 交付物: 链下清算监控
  - 依赖: Phase 1完成 + Phase 2合约部署
  - 验收标准:
    - ✅ 每15秒扫描所有真实杠杆订单
    - ✅ 调用合约checkLiquidation()
    - ✅ 触发清算时调用liquidate()
    - ✅ 失败重试机制（3次）
  - 核心逻辑:
    ```rust
    async fn liquidation_cron() {
        loop {
            let orders = fetch_real_leverage_orders().await;
            for order in orders {
                let current_odds = fetch_current_odds(order.market_id).await;
                if contract.check_liquidation(order.id, current_odds).await? {
                    contract.liquidate(order.id).await?;
                }
            }
            tokio::time::sleep(Duration::from_secs(15)).await;
        }
    }
    ```

- [ ] **任务B2.2**: 清算通知系统
  - 优先级: P1
  - 工作量: 2天
  - 交付物: 用户通知
  - 依赖: 任务B2.1
  - 验收标准:
    - ✅ 清算前30分钟预警（邮件/短信）
    - ✅ 清算执行后通知用户
    - ✅ 清算历史记录API

#### Week 7-8: 利息计算服务

- [ ] **任务B2.3**: 利息累积Cron任务
  - 优先级: P0
  - 工作量: 3天
  - 交付物: 利息计算服务
  - 依赖: Phase 2合约部署
  - 验收标准:
    - ✅ 每1小时计算所有订单利息
    - ✅ 调用合约accrueInterest()
    - ✅ 实时利息查询API
  - 核心逻辑:
    ```rust
    async fn interest_accrual_cron() {
        loop {
            let orders = fetch_real_leverage_orders().await;
            for order in orders {
                contract.accrue_interest(order.id).await?;
            }
            tokio::time::sleep(Duration::from_secs(3600)).await;
        }
    }
    ```

#### Week 9-10: LP池管理API

- [ ] **任务B2.4**: LP池数据API
  - 优先级: P0
  - 工作量: 3天
  - 交付物: LP管理接口
  - 依赖: Phase 2合约部署
  - 验收标准:
    - ✅ GET /lp/pool/stats - 池统计（TVL, 使用率, APR）
    - ✅ GET /lp/pool/history - 历史数据
    - ✅ GET /lp/users/:address - LP用户收益查询
  - 返回数据示例:
    ```json
    {
      "total_liquidity": 1000000,
      "total_borrowed": 500000,
      "utilization_rate": 0.5,
      "current_apr": 0.08,
      "lp_count": 150
    }
    ```

---

## 三、前端任务清单

### Phase 1：虚拟杠杆UI（10周）

#### Week 3-4: 杠杆下注界面

- [ ] **任务F1.1**: 杠杆选择器组件
  - 优先级: P0
  - 工作量: 2天
  - 交付物: LeverageSelector.tsx
  - 依赖: 无
  - 验收标准:
    - ✅ 1x/2x/3x/5x四档切换
    - ✅ 选中状态高亮
    - ✅ 响应式设计（移动端友好）
  - 技术栈: Next.js + Tailwind CSS
  - 组件代码:
    ```tsx
    <LeverageSelector
      options={[1, 2, 3, 5]}
      selected={leverage}
      onChange={setLeverage}
    />
    ```

- [ ] **任务F1.2**: 收益预览组件
  - 优先级: P0
  - 工作量: 3天
  - 交付物: ProfitPreview.tsx
  - 依赖: 任务F1.1
  - 验收标准:
    - ✅ 实时计算有效投注（amount × leverage）
    - ✅ 显示锁定赔率
    - ✅ 计算最大收益（effectiveAmount × odds）
    - ✅ 显示最大损失（本金）
  - 显示内容:
    ```
    📊 收益预览：
    有效投注: 200 KMARK
    赔率锁定: 1.85x
    最大收益: 270 KMARK
    最大损失: 100 KMARK
    ```

- [ ] **任务F1.3**: 风险提示组件
  - 优先级: P1
  - 工作量: 2天
  - 交付物: RiskWarning.tsx
  - 依赖: 任务F1.1
  - 验收标准:
    - ✅ 根据杠杆倍数显示风险等级
    - ✅ 1x-2x: 低风险（绿色）
    - ✅ 3x-4x: 中风险（黄色）
    - ✅ 5x: 高风险（橙色）
    - ✅ 首次使用弹窗教育
  - 风险提示文案:
    ```
    ⚠️ 风险提示：
    - 杠杆放大收益，同时最大损失=本金
    - 虚拟杠杆无清算风险
    - 建议从低杠杆开始体验
    ```

#### Week 4: 下注交互流程

- [ ] **任务F1.4**: 合约交互集成
  - 优先级: P0
  - 工作量: 3天
  - 交付物: usePlaceLeverageBet Hook
  - 依赖: 任务F1.2
  - 验收标准:
    - ✅ ethers.js调用placeLeverageBet()
    - ✅ 加载状态显示（Pending, Confirming）
    - ✅ 成功/失败提示（Toast）
    - ✅ 错误处理（余额不足, 市场关闭）
  - Hook示例:
    ```tsx
    const { placeBet, isLoading, error } = usePlaceLeverageBet();

    await placeBet({
      marketId: 123,
      amount: parseEther("100"),
      leverage: 5,
      option: 0
    });
    ```

- [ ] **任务F1.5**: 交易确认弹窗
  - 优先级: P0
  - 工作量: 2天
  - 交付物: ConfirmBetModal.tsx
  - 依赖: 任务F1.4
  - 验收标准:
    - ✅ 显示所有下注参数（金额, 杠杆, 赔率, 收益）
    - ✅ 二次风险确认
    - ✅ Gas费预估
    - ✅ 滑点设置（默认5%）

#### Week 5-6: 订单管理界面

- [ ] **任务F1.6**: 订单列表页面
  - 优先级: P0
  - 工作量: 3天
  - 交付物: OrdersPage.tsx
  - 依赖: 任务F1.4
  - 验收标准:
    - ✅ 查询用户所有订单（API调用）
    - ✅ 订单状态过滤（进行中/已结算/已清算）
    - ✅ 分页加载（每页20条）
    - ✅ 订单详情跳转

- [ ] **任务F1.7**: 订单详情组件
  - 优先级: P1
  - 工作量: 2天
  - 交付物: OrderDetailCard.tsx
  - 依赖: 任务F1.6
  - 验收标准:
    - ✅ 显示订单完整信息（市场, 投入, 杠杆, 赔率）
    - ✅ 实时状态更新（WebSocket）
    - ✅ 结算后显示赔付金额
    - ✅ 一键领取收益按钮
  - 显示内容:
    ```
    订单 #12345
    市场: 曼城 vs 利物浦
    选项: 曼城获胜
    投入: 100 KMARK
    杠杆: 5x
    有效投注: 500 KMARK
    锁定赔率: 1.85x
    状态: ⏳ 等待结算
    ```

#### Week 6: 实时赔率集成

- [ ] **任务F1.8**: WebSocket客户端
  - 优先级: P0
  - 工作量: 3天
  - 交付物: useWebSocket Hook
  - 依赖: 后端WS服务
  - 验收标准:
    - ✅ 连接后端WebSocket服务
    - ✅ 订阅市场赔率更新
    - ✅ 断线重连机制
    - ✅ 心跳保持连接
  - Hook示例:
    ```tsx
    const { odds, isConnected } = useWebSocket(marketId);

    // odds: { odds_a: 1.85, odds_b: 2.10 }
    ```

- [ ] **任务F1.9**: 赔率变化动画
  - 优先级: P2
  - 工作量: 2天
  - 交付物: OddsDisplay组件
  - 依赖: 任务F1.8
  - 验收标准:
    - ✅ 赔率上升→绿色闪烁
    - ✅ 赔率下降→红色闪烁
    - ✅ 平滑过渡动画（0.3秒）

#### Week 7: 新手引导

- [ ] **任务F1.10**: 首次使用教程
  - 优先级: P1
  - 工作量: 3天
  - 交付物: OnboardingTutorial组件
  - 依赖: 任务F1.3
  - 验收标准:
    - ✅ 3步引导（连接钱包 → 选择杠杆 → 确认下注）
    - ✅ 视频教程嵌入（3分钟）
    - ✅ 跳过选项（不再显示）
    - ✅ localStorage记录状态

- [ ] **任务F1.11**: 模拟投注模式
  - 优先级: P2
  - 工作量: 3天
  - 交付物: SimulationMode功能
  - 依赖: 任务F1.10
  - 验收标准:
    - ✅ 模拟下注（不花真钱）
    - ✅ 模拟结算（随机结果）
    - ✅ 体验完整流程
    - ✅ 转换到真实模式按钮

#### Week 10: 上线准备

- [ ] **任务F1.12**: 前端部署
  - 优先级: P0
  - 工作量: 2天
  - 交付物: 生产环境部署
  - 依赖: 所有前端任务
  - 验收标准:
    - ✅ Vercel部署（Next.js优化）
    - ✅ CDN加速（图片/静态资源）
    - ✅ SEO优化（Meta标签）
    - ✅ 分析工具集成（Google Analytics）

---

### Phase 2：混合模式UI（14周，条件触发）

#### Week 10: 模式切换界面

- [ ] **任务F2.1**: 模式选择组件
  - 优先级: P0
  - 工作量: 3天
  - 交付物: ModeSelector.tsx
  - 依赖: Phase 1完成 + Phase 2合约上线
  - 验收标准:
    - ✅ 新手模式 ⇄ 专业模式切换
    - ✅ 模式特性对比表格
    - ✅ 首次使用模式推荐
  - 界面内容:
    ```
    ┌─────────────────────────────────────┐
    │  选择交易模式：                      │
    │  ○ 新手模式（虚拟杠杆 1x-5x）       │
    │     - 无清算风险                     │
    │     - 简单易用                       │
    │  ◉ 专业模式（真实杠杆 2x-10x）      │
    │     - 更高杠杆                       │
    │     - 需清算管理                     │
    └─────────────────────────────────────┘
    ```

- [ ] **任务F2.2**: 专业模式下注界面
  - 优先级: P0
  - 工作量: 4天
  - 交付物: RealLeverageBetForm.tsx
  - 依赖: 任务F2.1
  - 验收标准:
    - ✅ 抵押品输入
    - ✅ 杠杆选择（2x/5x/10x）
    - ✅ 清算线实时显示
    - ✅ 当前赔率 vs 清算线距离
    - ✅ 利息预估显示
  - 界面参考:
    ```
    🔧 专业模式（真实杠杆）
    抵押品: [100] KMARK
    杠杆: ○ 2x  ○ 5x  ◉ 10x

    📊 风险评估：
    总投注: 1000 KMARK
    借款: 900 KMARK
    利息: 0.25 KMARK（3% APR × 24h）
    清算线: 1.11x
    当前赔率: 1.85x
    安全距离: 40%
    ```

#### Week 11: 清算线监控

- [ ] **任务F2.3**: 清算线可视化
  - 优先级: P0
  - 工作量: 3天
  - 交付物: LiquidationChart.tsx
  - 依赖: 任务F2.2
  - 验收标准:
    - ✅ 实时赔率曲线图
    - ✅ 清算线水平线（红色）
    - ✅ 安全区域（绿色）
    - ✅ 危险区域（橙色/红色）
  - 图表库: recharts

- [ ] **任务F2.4**: 清算预警通知
  - 优先级: P1
  - 工作量: 2天
  - 交付物: LiquidationAlert组件
  - 依赖: 任务F2.3
  - 验收标准:
    - ✅ 距离清算线<20%: 橙色警告
    - ✅ 距离清算线<10%: 红色警告
    - ✅ 浏览器通知（需授权）
    - ✅ 邮件/短信通知（可选）

#### Week 12-13: LP池界面

- [ ] **任务F2.5**: LP池统计页面
  - 优先级: P0
  - 工作量: 3天
  - 交付物: LiquidityPoolPage.tsx
  - 依赖: 后端LP API
  - 验收标准:
    - ✅ TVL显示
    - ✅ 使用率显示
    - ✅ 当前APR显示
    - ✅ 历史收益图表（7天/30天）

- [ ] **任务F2.6**: LP存取界面
  - 优先级: P0
  - 工作量: 3天
  - 交付物: LPDepositWithdraw组件
  - 依赖: 任务F2.5
  - 验收标准:
    - ✅ 存入KMARK（deposit）
    - ✅ 提取本金+收益（withdraw）
    - ✅ LP份额显示
    - ✅ 预估收益计算

- [ ] **任务F2.7**: LP收益查询
  - 优先级: P1
  - 工作量: 2天
  - 交付物: LPEarningsCard组件
  - 依赖: 任务F2.6
  - 验收标准:
    - ✅ 累计收益
    - ✅ 实时APR
    - ✅ 历史收益记录
    - ✅ 一键复投按钮

---

## 📊 任务统计

### Phase 1（10周）

| 模块 | 任务数 | 预估工时 | 关键里程碑 |
|-----|-------|---------|-----------|
| **合约端** | 20 | 55天 | Week 10: 主网上线 |
| **后端** | 10 | 32天 | Week 10: 服务上线 |
| **前端** | 12 | 34天 | Week 10: UI上线 |
| **总计** | 42 | 121天 | - |

### Phase 2（14周）

| 模块 | 任务数 | 预估工时 | 关键里程碑 |
|-----|-------|---------|-----------|
| **合约端** | 12 | 45天 | Week 14: 主网升级 |
| **后端** | 4 | 15天 | Week 10: 清算系统上线 |
| **前端** | 7 | 22天 | Week 13: 混合模式上线 |
| **总计** | 23 | 82天 | - |

---

## ⚠️ 关键依赖关系

### 跨模块依赖

1. **前端 → 后端**:
   - F1.8 (WebSocket客户端) 依赖 B1.3 (WebSocket服务器)
   - F1.6 (订单列表) 依赖 B1.9 (RESTful API)

2. **后端 → 合约**:
   - B1.5 (Web3 Provider) 依赖 任务1.1 (合约部署)
   - B2.1 (清算监控) 依赖 任务P2.5 (清算合约)

3. **前端 → 合约**:
   - F1.4 (合约交互) 依赖 任务1.2 (placeLeverageBet)
   - F2.2 (专业模式) 依赖 任务P2.3 (placeRealLeverageBet)

### 阻塞任务（Critical Path）

Phase 1 关键路径：
```
任务1.1 → 任务1.2 → 任务1.3 → 任务3.2 → 任务5.1 → 任务8.1 → 任务10.1
```

Phase 2 关键路径：
```
任务P2.1 → 任务P2.3 → 任务P2.6 → 任务P2.9 → 任务P2.12
```

---

## 🚨 风险任务标注

| 任务 | 风险等级 | 风险原因 | 缓解措施 |
|-----|---------|---------|---------|
| 任务1.3 | 🔴 高 | 最低赔付保证算法复杂 | 充分单元测试 + 审计重点 |
| 任务2.1 | 🟡 中 | 透明代理升级风险 | OpenZeppelin插件验证 |
| 任务P2.4 | 🔴 高 | 清算线计算错误影响大 | 多轮测试 + 审计 |
| 任务B2.1 | 🟡 中 | 清算监控服务稳定性 | 多重备份 + 告警 |
| 任务F2.3 | 🟢 低 | 图表可视化 | 成熟图表库 |

---

## 📅 下一步行动

### 本周（Week 1）行动项

**管理层**:
- [ ] 审批Phase 1预算（$65K）
- [ ] 确认开发团队人选（Solidity工程师 × 2, Rust工程师 × 1, 前端工程师 × 2）
- [ ] 安排Kick-off会议

**技术团队**:
- [ ] 搭建开发环境（Hardhat + BSC Testnet配置）
- [ ] 开始任务1.1（合约基础结构）
- [ ] 开始任务B1.1（赔率计算引擎）

**产品团队**:
- [ ] PRD最终确认
- [ ] 用户教育内容准备（杠杆教程视频）
- [ ] 签署审计公司合同（CertiK/PeckShield）

---

**文档版本**: v1.0
**维护者**: 开发团队
**下次审查**: Phase 1 Week 5
**联系方式**: [待定]
