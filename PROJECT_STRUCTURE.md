# KMarket 项目结构说明

## 📁 总体架构

KMarket采用**前后端分离 + 智能合约独立**的多子项目架构:

```
KMarket/                           # 项目总根目录
├── contracts/                     # 智能合约子项目 ✅ 已完成
├── backend/                       # 后端服务子项目 (待开发)
├── frontend/                      # 前端应用子项目 (待开发)
├── docs/                          # 项目级文档
├── README.md                      # 项目总说明
└── .gitignore                     # 项目级Git配置
```

## 🎯 子项目说明

### 1. contracts/ - 智能合约子项目 ✅

**状态**: 开发完成,待测试和审计

**技术栈**:
- Solidity ^0.8.19
- OpenZeppelin Contracts ^5.0.0
- Hardhat ^2.19.0
- BSC (Binance Smart Chain)

**目录结构**:
```
contracts/                          # 合约子项目根目录
├── KMARKToken.sol                 # BEP-20代币合约
├── PredictionMarket.sol           # 预测市场核心合约
├── hardhat.config.js              # Hardhat配置
├── package.json                   # 依赖管理
├── .env.example                   # 环境变量模板
├── .gitignore                     # Git忽略规则
├── README.md                      # 合约子项目说明
├── QUICKSTART.md                  # 快速启动指南
├── scripts/                       # 部署脚本
│   ├── deploy.js
│   └── verify.js
├── test/                          # 单元测试
│   └── KMARKToken.test.js
├── docs/                          # 合约文档
│   ├── SECURITY_CHECKLIST.md
│   ├── CONTRACT_ANALYSIS.md
│   └── IMPLEMENTATION_SUMMARY.md
├── deployments/                   # 部署记录(git忽略)
├── cache/                         # 编译缓存(git忽略)
└── artifacts/                     # 编译产物(git忽略)
```

**快速开始**:
```bash
cd contracts
npm install
npm run compile
npm run test
npm run deploy:testnet
```

**关键文档**:
- [contracts/README.md](contracts/README.md) - 详细说明
- [contracts/QUICKSTART.md](contracts/QUICKSTART.md) - 快速部署
- [contracts/docs/CONTRACT_ANALYSIS.md](contracts/docs/CONTRACT_ANALYSIS.md) - 安全分析

---

### 2. backend/ - 后端服务子项目 🚧

**状态**: 待开发

**技术栈** (规划):
- Node.js / Python / Go (待定)
- Express / FastAPI (待定)
- PostgreSQL / MongoDB (待定)
- Redis (缓存)

**功能规划**:
- 用户认证和授权
- 市场数据聚合
- 赔率计算引擎
- 订单管理系统
- 通知推送服务
- 数据分析和统计

**目录结构** (建议):
```
backend/
├── src/
│   ├── controllers/
│   ├── services/
│   ├── models/
│   └── routes/
├── config/
├── tests/
├── package.json / requirements.txt
└── README.md
```

---

### 3. frontend/ - 前端应用子项目 🚧

**状态**: 待开发

**技术栈** (规划):
- React / Vue / Next.js (待定)
- Web3.js / Ethers.js
- TailwindCSS / Material-UI (待定)
- Redux / Zustand (状态管理)

**功能规划**:
- 用户钱包连接 (MetaMask等)
- 市场浏览和搜索
- 下注界面
- 订单管理
- 个人中心
- 数据可视化

**目录结构** (建议):
```
frontend/
├── src/
│   ├── components/
│   ├── pages/
│   ├── hooks/
│   ├── utils/
│   └── store/
├── public/
├── package.json
└── README.md
```

---

## 📋 开发顺序建议

### Phase 1: 智能合约 (当前阶段) ✅
- [x] 合约开发完成
- [x] 单元测试 (KMARKToken)
- [ ] 补充测试 (PredictionMarket)
- [ ] 安全审计
- [ ] 测试网部署和验证

### Phase 2: 后端服务
- [ ] 技术栈选型
- [ ] 数据库设计
- [ ] API设计
- [ ] 核心功能开发
- [ ] 与合约集成测试

### Phase 3: 前端应用
- [ ] UI/UX设计
- [ ] 组件开发
- [ ] Web3集成
- [ ] 与后端集成
- [ ] E2E测试

### Phase 4: 集成和上线
- [ ] 完整系统集成测试
- [ ] 性能优化
- [ ] 安全加固
- [ ] 主网部署
- [ ] 监控和运维

---

## 🔗 子项目间的交互

```
┌─────────────┐
│  Frontend   │
│   (Web3)    │
└──────┬──────┘
       │
       ├─────────────────┐
       │                 │
       ↓                 ↓
┌─────────────┐   ┌─────────────┐
│   Backend   │   │  Contracts  │
│     API     │   │    (BSC)    │
└──────┬──────┘   └─────────────┘
       │
       ↓
┌─────────────┐
│  Database   │
└─────────────┘
```

### 数据流:
1. **前端 ↔ 合约**: 直接通过Web3调用(下注、查询)
2. **前端 ↔ 后端**: RESTful API(用户管理、数据分析)
3. **后端 ↔ 合约**: 链下数据聚合、事件监听

---

## 🛠️ 开发环境设置

### 全局要求
- Node.js >= 16.0.0
- Git
- 代码编辑器 (VSCode推荐)

### 子项目独立依赖

**Contracts**:
```bash
cd contracts
npm install
```

**Backend** (未来):
```bash
cd backend
npm install  # 或 pip install -r requirements.txt
```

**Frontend** (未来):
```bash
cd frontend
npm install
```

---

## 📚 文档位置

### 项目级文档
- `README.md` - 项目总说明
- `PROJECT_STRUCTURE.md` - 本文档
- `docs/dev_plans/` - 开发计划

### 合约文档
- `contracts/README.md` - 合约子项目说明
- `contracts/QUICKSTART.md` - 快速启动
- `contracts/docs/` - 技术和安全文档

### 后端文档 (未来)
- `backend/README.md` - 后端说明
- `backend/docs/` - API文档

### 前端文档 (未来)
- `frontend/README.md` - 前端说明
- `frontend/docs/` - 组件文档

---

## 🔐 安全考虑

### 环境变量管理
- 每个子项目有独立的`.env`文件
- 使用`.env.example`作为模板
- **永远不要**提交`.env`到Git

### Git忽略规则
- 项目根目录: `.gitignore` (全局规则)
- 各子项目: 独立的`.gitignore` (特定规则)

### 密钥管理
- **开发**: 测试网私钥 (限制金额)
- **生产**: 多签钱包 + 硬件钱包
- **CI/CD**: 使用加密的secrets

---

## 🚀 部署架构 (规划)

### 开发环境
- Contracts: BSC Testnet
- Backend: 本地/开发服务器
- Frontend: 本地开发服务器

### 测试环境
- Contracts: BSC Testnet
- Backend: 测试服务器
- Frontend: 测试域名
- 数据库: 独立测试DB

### 生产环境
- Contracts: BSC Mainnet
- Backend: 云服务器集群 (负载均衡)
- Frontend: CDN + 静态托管
- 数据库: 主从复制 + 备份

---

## 📞 获取帮助

### 合约相关
- 查看 [contracts/README.md](contracts/README.md)
- 阅读 [contracts/docs/](contracts/docs/)

### 项目整体
- 查看 [README.md](README.md)
- 提交 GitHub Issues

### 外部资源
- [BSC文档](https://docs.bnbchain.org/)
- [Hardhat文档](https://hardhat.org/docs)
- [OpenZeppelin](https://docs.openzeppelin.com/)

---

**最后更新**: 2025-01-06
**项目状态**: 合约开发完成,后端和前端待开发
**当前阶段**: Phase 1 (智能合约)
