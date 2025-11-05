# BSC预测市场项目文档

> **项目名称**: KMarket BSC Prediction Market
> **架构版本**: v2.0（赔率参数化）+ 杠杆功能（Phase 1/2）
> **最后更新**: 2025-01-05

---

## 📚 核心文档（3份）

### 1️⃣ 产品需求文档 - [PRD.md](./PRD.md)

**适合阅读**：产品经理、管理层、运营团队

**核心内容**：
- 项目概述与市场定位
- v2.0架构需求（赔率参数化）
- Phase 1虚拟杠杆需求
- Phase 2真实杠杆需求
- 功能规划与用户体验设计
- 成功指标（Week 10/24评估）

**阅读时长**：20分钟

---

### 2️⃣ 技术方案文档 - [TECHNICAL_SPEC.md](./TECHNICAL_SPEC.md)

**适合阅读**：技术总监、智能合约工程师、后端工程师

**核心内容**：
- 系统架构设计
- v2.0赔率参数化实现
- Phase 1虚拟杠杆实现（含核心代码）
- Phase 2真实杠杆实现（含核心代码）
- 透明代理升级策略
- 开发时间线（Phase 1: 10周，Phase 2: 14周）

**阅读时长**：30分钟

---

### 3️⃣ 业务决策文档 - [BUSINESS_PLAN.md](./BUSINESS_PLAN.md)

**适合阅读**：CEO、CFO、投资人、管理层

**核心内容**：
- 成本预算（Phase 1: $65K，Phase 2: $75K）
- 收入预测与ROI分析（Year 1: 571% ROI）
- 风险评估与缓解措施
- Week 10决策框架（4项指标评估）
- Week 24决策框架（Phase 2评估）
- 3年财务预测

**阅读时长**：25分钟

---

## 🎯 快速开始

### 如果您是管理层/决策者

**推荐阅读顺序**：
1. [BUSINESS_PLAN.md](./BUSINESS_PLAN.md) - 了解成本与ROI
2. [PRD.md](./PRD.md) - 理解产品需求
3. [TECHNICAL_SPEC.md](./TECHNICAL_SPEC.md) - 了解技术可行性

**关键信息速览**：
```yaml
总预算: $140K（分阶段：$65K + $75K）
周期: Phase 1（10周）+ Phase 2（14周，条件触发）
ROI: Year 1达571%，回本周期<2个月
关键决策点: Week 10（是否启动Phase 2）
风险: 分阶段投入，MVP失败仅损失$65K
```

---

### 如果您是产品经理

**推荐阅读顺序**：
1. [PRD.md](./PRD.md) - 完整产品需求
2. [BUSINESS_PLAN.md](./BUSINESS_PLAN.md) - 商业目标
3. [TECHNICAL_SPEC.md](./TECHNICAL_SPEC.md) - 技术约束

**关键任务**：
- Week 1: PRD最终确认
- Week 5: 测试网用户体验验证
- Week 10: 4项指标评估报告

---

### 如果您是技术总监/开发工程师

**推荐阅读顺序**：
1. [TECHNICAL_SPEC.md](./TECHNICAL_SPEC.md) - 技术方案详解
2. [PRD.md](./PRD.md) - 理解产品需求
3. [BUSINESS_PLAN.md](./BUSINESS_PLAN.md) - 了解时间与成本约束

**关键任务**：
- Week 1-2: PredictionMarketVirtualLeverage.sol开发
- Week 2: OpenZeppelin透明代理集成
- Week 5: BSC Testnet部署
- Week 8: 安全审计配合

---

## 📊 文档对比

| 维度 | PRD | TECHNICAL_SPEC | BUSINESS_PLAN |
|-----|-----|---------------|--------------|
| **受众** | 产品/运营 | 技术团队 | 管理层/投资人 |
| **重点** | 需求与功能 | 架构与实现 | 成本与ROI |
| **页数** | ~30页 | ~25页 | ~30页 |
| **代码** | 无 | 有（核心逻辑） | 无 |
| **财务** | 成功指标 | 开发时间线 | 详细预算 |

---

## ⚡ 快速查找

**Q: Phase 1和Phase 2有什么区别？**
→ [PRD.md - 2.2节](./PRD.md#22-杠杆功能需求待实现)

**Q: v2.0架构如何节省Gas费？**
→ [TECHNICAL_SPEC.md - 1.2节](./TECHNICAL_SPEC.md#12-v20核心创新)

**Q: Week 10如何决策是否启动Phase 2？**
→ [BUSINESS_PLAN.md - 4.1节](./BUSINESS_PLAN.md#41-week-10决策门phase-1评估)

**Q: 虚拟杠杆和真实杠杆的技术实现？**
→ [TECHNICAL_SPEC.md - 二、三章](./TECHNICAL_SPEC.md#二phase-1虚拟杠杆实现)

**Q: Phase 1需要多少预算？**
→ [BUSINESS_PLAN.md - 1.1节](./BUSINESS_PLAN.md#11-phase-1预算虚拟杠杆mvp)

**Q: 最低赔付保证机制是什么？**
→ [TECHNICAL_SPEC.md - 2.2节](./TECHNICAL_SPEC.md#22-关键技术点)

---

## 📁 技术资源

### 智能合约

**已有合约**：
- [PredictionMarket.sol](../../contracts/prediction_market/PredictionMarket.sol) - v2.0核心合约
- [KMARKToken.sol](../../contracts/prediction_market/KMARKToken.sol) - BEP-20代币

**待开发合约**（Phase 1）：
- PredictionMarketVirtualLeverage.sol - 虚拟杠杆合约
- TransparentUpgradeableProxy - OpenZeppelin代理

**待开发合约**（Phase 2）：
- LeverageLiquidityPool.sol - 流动性池合约
- VirtualLeverageV2.sol - V2升级合约（虚拟+真实杠杆）

### OpenZeppelin资源

- [Upgrades Plugins](https://docs.openzeppelin.com/upgrades-plugins/1.x/)
- [Transparent Proxy Pattern](https://docs.openzeppelin.com/contracts/4.x/api/proxy)
- [Writing Upgradeable Contracts](https://docs.openzeppelin.com/upgrades-plugins/1.x/writing-upgradeable)

### 参考项目

- [dYdX](https://dydx.exchange/) - 隔离保证金杠杆交易
- [GMX](https://gmx.io/) - 流动性池模式
- [Polymarket](https://polymarket.com/) - 预测市场平台

---

## 🗓️ 项目时间线

```
2025 Q1
├─ Week 1-10: Phase 1开发与上线（$65K）
│  ├─ Week 1-2: 合约开发
│  ├─ Week 3-4: 前端开发
│  ├─ Week 5: 测试网部署 ⭐ Checkpoint
│  ├─ Week 6-7: 内部测试
│  ├─ Week 8: 安全审计
│  ├─ Week 9: 审计修复
│  └─ Week 10: 主网上线 + 评估 ⭐ Decision Gate

2025 Q2（条件触发）
├─ Week 11-24: Phase 2开发（$75K）
│  ├─ Week 11-14: 流动性池开发
│  ├─ Week 15-18: 真实杠杆开发
│  ├─ Week 19-20: 清算系统开发
│  ├─ Week 21-22: 集成测试
│  ├─ Week 23: 安全审计
│  └─ Week 24: 主网升级 + 评估 ⭐ Decision Gate

2025 Q3-Q4
└─ Phase 3: 高级功能
   ├─ 跨市场套利
   ├─ 社交交易（跟单）
   └─ 多链扩展
```

---

## 🎬 立即行动

### 本周任务（Week 1）

**管理层**：
- [ ] 审批Phase 1预算（$65K）
- [ ] 确认开发团队人选
- [ ] 安排Kick-off会议

**技术团队**：
- [ ] 搭建开发环境（Hardhat + BSC Testnet）
- [ ] 开始VirtualLeverageV1.sol开发
- [ ] OpenZeppelin代理合约研究

**产品团队**：
- [ ] PRD最终确认
- [ ] 用户教育内容准备（杠杆教程）
- [ ] 签署审计公司合同

---

## 📞 联系方式

**项目负责人**: [待定]
**技术负责人**: [待定]
**产品负责人**: [待定]

**项目仓库**: F:\python\web3\KMarket
**文档位置**: docs/bsc_prediction_market/

---

**文档版本**: v2.0（精简版）
**创建日期**: 2025-01-05
**维护者**: PM Agent + Teams
**下次审查**: Phase 1 Week 5
