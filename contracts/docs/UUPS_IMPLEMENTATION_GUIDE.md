# 🔧 UUPS实施指南

## 📋 文档概览

本文档提供PredictionMarket合约UUPS升级改造的逐步实施指南。

**版本**: 1.0.0
**日期**: 2025-11-29
**目标**: 从标准合约迁移到UUPS可升级架构
**预计时间**: 3-5天

---

## 🎯 实施路线图

```
Phase 1: 环境准备 (0.5天)
    ↓
Phase 2: 合约改造 (1.5天)
    ↓
Phase 3: 测试开发 (1天)
    ↓
Phase 4: 部署脚本 (0.5天)
    ↓
Phase 5: 测试网验证 (1天)
    ↓
Phase 6: 主网部署 (0.5天)
```

---

## 📦 Phase 1: 环境准备

### 1.1 安装依赖

```bash
# 安装OpenZeppelin可升级合约库
npm install --save-dev @openzeppelin/contracts-upgradeable
npm install --save-dev @openzeppelin/hardhat-upgrades

# 验证安装
npx hardhat --version
```

### 1.2 配置Hardhat

编辑 `hardhat.config.js`:

```javascript
require("@openzeppelin/hardhat-upgrades");
require("@nomicfoundation/hardhat-verify");

module.exports = {
    solidity: {
        version: "0.8.20",
        settings: {
            optimizer: {
                enabled: true,
                runs: 200
            }
        }
    },
    networks: {
        bscTestnet: {
            url: process.env.BSC_TESTNET_RPC || "https://data-seed-prebsc-1-s1.binance.org:8545",
            accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
            chainId: 97
        },
        bscMainnet: {
            url: process.env.BSC_MAINNET_RPC || "https://bsc-dataseed1.binance.org",
            accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
            chainId: 56
        }
    },
    etherscan: {
        apiKey: {
            bscTestnet: process.env.BSCSCAN_API_KEY,
            bsc: process.env.BSCSCAN_API_KEY
        }
    }
};
```

### 1.3 环境变量配置

创建 `.env` 文件:

```bash
# 网络配置
BSC_TESTNET_RPC=https://data-seed-prebsc-1-s1.binance.org:8545
BSC_MAINNET_RPC=https://bsc-dataseed1.binance.org

# 部署账户私钥
PRIVATE_KEY=your_private_key_here

# BscScan API密钥
BSCSCAN_API_KEY=your_bscscan_api_key

# 合约地址
KMARK_TOKEN_ADDRESS=0x...
PLATFORM_FEE_WALLET=0x...
```

### 1.4 创建目录结构

```bash
# 创建UUPS相关目录
mkdir -p contracts/upgradeable/storage
mkdir -p scripts/deploy
mkdir -p scripts/upgrade
mkdir -p scripts/utils
mkdir -p test/unit
mkdir -p test/integration
mkdir -p deployments
```

---

## 🔨 Phase 2: 合约改造

### 2.1 创建存储布局合约

创建 `contracts/upgradeable/storage/PredictionMarketStorageV1.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/token/ERC20/IERC20Upgradeable.sol";

abstract contract PredictionMarketStorageV1 {
    // OpenZeppelin预留槽位 (0-53)
    // 由Initializable, Ownable, ReentrancyGuard, UUPS占用

    // 业务状态变量 (54+)
    IERC20Upgradeable internal _kmarkToken;
    uint256 internal _nextMarketId;
    uint256 internal _nextOrderId;
    uint256 internal _defaultPlatformFeeRate;
    address internal _platformFeeWallet;
    uint256 internal _minBetAmount;
    uint256 internal _maxBetAmount;
    bool internal _paused;

    // 映射
    mapping(uint256 => Market) internal _markets;
    mapping(uint256 => Order) internal _orders;
    mapping(address => uint256[]) internal _userOrders;
    mapping(uint256 => uint256[]) internal _marketOrders;

    // 枚举和结构体
    enum MarketStatus { Pending, Active, Settled, Cancelled }
    enum SettlementResult { None, OptionA, OptionB, Draw }

    struct Market {
        uint256 id;
        string title;
        string description;
        string optionA;
        string optionB;
        uint256 startTime;
        uint256 endTime;
        MarketStatus status;
        SettlementResult result;
        uint256 totalBetsA;
        uint256 totalBetsB;
        uint256 totalAmountA;
        uint256 totalAmountB;
        uint256 totalOrders;
        uint256 platformFeeRate;
        uint256 platformFeeCollected;
        uint256 createdAt;
        uint256 settledAt;
    }

    struct Order {
        uint256 id;
        address user;
        uint256 marketId;
        uint256 amount;
        uint256 odds;
        uint8 option;
        uint256 potentialPayout;
        uint256 actualPayout;
        uint256 platformFee;
        uint256 timestamp;
        bool settled;
        bool claimed;
    }

    // 常量
    uint256 internal constant MIN_ODDS = 100;
    uint256 internal constant MAX_ODDS = 10000;
    uint256 internal constant MAX_ACTIVE_MARKETS = 100;
    uint256 internal constant MAX_BATCH_SIZE = 20;
    uint256 internal constant MAX_FEE_RATE = 1000;

    // 预留扩展空间
    uint256[50] private __gap;
}
```

### 2.2 改造主合约

创建 `contracts/upgradeable/PredictionMarketV1.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "./storage/PredictionMarketStorageV1.sol";

contract PredictionMarketV1 is
    Initializable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable,
    PredictionMarketStorageV1
{
    // ============ 事件 ============
    event MarketCreated(uint256 indexed marketId, string title, string optionA, string optionB, uint256 startTime, uint256 endTime);
    event MarketStatusUpdated(uint256 indexed marketId, MarketStatus oldStatus, MarketStatus newStatus);
    event MarketSettled(uint256 indexed marketId, SettlementResult result, uint256 timestamp);
    event BetPlaced(uint256 indexed orderId, address indexed user, uint256 indexed marketId, uint256 amount, uint256 odds, uint8 option, uint256 potentialPayout);
    event RewardClaimed(uint256 indexed orderId, address indexed user, uint256 amount);
    event ContractUpgraded(address indexed newImplementation, string version);

    // ============ 修饰符 ============
    modifier whenNotPaused() {
        require(!_paused, "Contract paused");
        _;
    }

    // ============ 构造函数 ============
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    // ============ 初始化 ============
    function initialize(
        address kmarkToken_,
        address platformFeeWallet_
    ) public initializer {
        require(kmarkToken_ != address(0), "Zero token");
        require(platformFeeWallet_ != address(0), "Zero wallet");

        __Ownable_init(msg.sender);
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();

        _kmarkToken = IERC20Upgradeable(kmarkToken_);
        _platformFeeWallet = platformFeeWallet_;
        _defaultPlatformFeeRate = 250;
        _minBetAmount = 1 * 10**18;
        _maxBetAmount = 1_000_000 * 10**18;
        _nextMarketId = 1;
        _nextOrderId = 1;
        _paused = false;
    }

    // ============ 升级授权 ============
    function _authorizeUpgrade(address newImplementation)
        internal
        override
        onlyOwner
    {
        emit ContractUpgraded(newImplementation, version());
    }

    // ============ 公共访问器 ============
    function kmarkToken() external view returns (address) {
        return address(_kmarkToken);
    }

    function nextMarketId() external view returns (uint256) {
        return _nextMarketId;
    }

    function nextOrderId() external view returns (uint256) {
        return _nextOrderId;
    }

    function defaultPlatformFeeRate() external view returns (uint256) {
        return _defaultPlatformFeeRate;
    }

    function platformFeeWallet() external view returns (address) {
        return _platformFeeWallet;
    }

    function minBetAmount() external view returns (uint256) {
        return _minBetAmount;
    }

    function maxBetAmount() external view returns (uint256) {
        return _maxBetAmount;
    }

    function paused() external view returns (bool) {
        return _paused;
    }

    function markets(uint256 marketId) external view returns (Market memory) {
        return _markets[marketId];
    }

    function orders(uint256 orderId) external view returns (Order memory) {
        return _orders[orderId];
    }

    function userOrders(address user) external view returns (uint256[] memory) {
        return _userOrders[user];
    }

    function marketOrders(uint256 marketId) external view returns (uint256[] memory) {
        return _marketOrders[marketId];
    }

    // ============ 业务函数 (从原合约迁移) ============

    function createMarket(
        string memory title,
        string memory description,
        string memory optionA,
        string memory optionB,
        uint256 startTime,
        uint256 endTime
    ) external onlyOwner whenNotPaused returns (uint256 marketId) {
        require(bytes(title).length > 0, "Empty title");
        require(bytes(optionA).length > 0, "Empty option A");
        require(bytes(optionB).length > 0, "Empty option B");
        require(endTime > startTime, "Invalid end time");

        marketId = _nextMarketId++;

        Market storage market = _markets[marketId];
        market.id = marketId;
        market.title = title;
        market.description = description;
        market.optionA = optionA;
        market.optionB = optionB;
        market.startTime = startTime;
        market.endTime = endTime;
        market.status = MarketStatus.Pending;
        market.platformFeeRate = _defaultPlatformFeeRate;
        market.createdAt = block.timestamp;

        emit MarketCreated(marketId, title, optionA, optionB, startTime, endTime);
    }

    // ... 其他所有业务函数,替换:
    // kmarkToken → _kmarkToken
    // markets → _markets
    // orders → _orders
    // nextMarketId → _nextMarketId
    // paused → _paused
    // 等等

    // ============ 版本管理 ============
    function version() public pure virtual returns (string memory) {
        return "1.0.0";
    }
}
```

### 2.3 代码迁移检查清单

```markdown
✅ 迁移检查清单:

基础设置:
□ 继承Initializable, OwnableUpgradeable, ReentrancyGuardUpgradeable, UUPSUpgradeable
□ 添加 constructor() { _disableInitializers(); }
□ 创建initialize()函数替代构造函数
□ 实现_authorizeUpgrade()函数

状态变量:
□ 所有public变量改为internal
□ 移除immutable关键字
□ 为每个internal变量添加public getter
□ 变量名添加下划线前缀 (_variableName)

业务逻辑:
□ 更新所有变量引用 (kmarkToken → _kmarkToken)
□ 保持函数签名不变
□ 保持事件定义不变
□ 保持modifier逻辑不变

版本管理:
□ 添加version()函数,标记为virtual
□ 版本号设置为"1.0.0"
```

---

## 🧪 Phase 3: 测试开发

### 3.1 单元测试

创建 `test/unit/PredictionMarketV1.test.js`:

```javascript
const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("PredictionMarketV1 UUPS", function () {
    let proxy, proxyAddress;
    let owner, user1, user2;
    let kmarkToken;

    beforeEach(async function () {
        [owner, user1, user2] = await ethers.getSigners();

        // 部署KMARK Token
        const MockERC20 = await ethers.getContractFactory("MockERC20");
        kmarkToken = await MockERC20.deploy("KMARK", "KMARK", ethers.parseEther("1000000"));

        // 部署V1代理
        const PredictionMarketV1 = await ethers.getContractFactory("PredictionMarketV1");
        proxy = await upgrades.deployProxy(
            PredictionMarketV1,
            [await kmarkToken.getAddress(), owner.address],
            { kind: 'uups', initializer: 'initialize' }
        );
        proxyAddress = await proxy.getAddress();
    });

    describe("初始化", function () {
        it("应该正确初始化", async function () {
            expect(await proxy.kmarkToken()).to.equal(await kmarkToken.getAddress());
            expect(await proxy.platformFeeWallet()).to.equal(owner.address);
            expect(await proxy.defaultPlatformFeeRate()).to.equal(250);
            expect(await proxy.nextMarketId()).to.equal(1);
            expect(await proxy.paused()).to.equal(false);
        });

        it("不能重复初始化", async function () {
            await expect(
                proxy.initialize(await kmarkToken.getAddress(), owner.address)
            ).to.be.revertedWith("Initializable: contract is already initialized");
        });
    });

    describe("市场管理", function () {
        it("应该能创建市场", async function () {
            const now = Math.floor(Date.now() / 1000);
            await proxy.createMarket(
                "BTC预测",
                "描述",
                "涨",
                "跌",
                now,
                now + 86400
            );

            const market = await proxy.markets(1);
            expect(market.title).to.equal("BTC预测");
            expect(market.id).to.equal(1);
            expect(await proxy.nextMarketId()).to.equal(2);
        });
    });

    describe("权限控制", function () {
        it("非owner不能升级", async function () {
            const V2 = await ethers.getContractFactory("PredictionMarketV2");
            const newImpl = await V2.deploy();

            await expect(
                proxy.connect(user1).upgradeTo(await newImpl.getAddress())
            ).to.be.revertedWith(/Ownable: caller is not the owner/);
        });
    });

    describe("版本管理", function () {
        it("应该返回正确版本", async function () {
            expect(await proxy.version()).to.equal("1.0.0");
        });
    });
});
```

### 3.2 升级场景测试

创建 `test/unit/UpgradeScenarios.test.js`:

```javascript
describe("升级场景", function () {
    it("V1→V2应该保留数据", async function () {
        // 1. V1创建市场
        const now = Math.floor(Date.now() / 1000);
        await proxy.createMarket("市场1", "描述", "A", "B", now, now + 86400);
        const marketBefore = await proxy.markets(1);

        // 2. 升级到V2
        const V2 = await ethers.getContractFactory("PredictionMarketV2");
        const upgradedProxy = await upgrades.upgradeProxy(proxyAddress, V2);

        // 3. 验证数据
        const marketAfter = await upgradedProxy.markets(1);
        expect(marketAfter.title).to.equal(marketBefore.title);
        expect(await upgradedProxy.version()).to.equal("2.0.0");
    });

    it("V2应该启用新功能", async function () {
        const V2 = await ethers.getContractFactory("PredictionMarketV2");
        const upgradedProxy = await upgrades.upgradeProxy(proxyAddress, V2);

        await upgradedProxy.setVipUser(user1.address, true, 500);
        const [isVip, rate] = await upgradedProxy.getVipStatus(user1.address);
        expect(isVip).to.be.true;
        expect(rate).to.equal(500);
    });
});
```

### 3.3 运行测试

```bash
# 运行所有测试
npx hardhat test

# 运行特定测试
npx hardhat test test/unit/PredictionMarketV1.test.js

# 生成覆盖率报告
npx hardhat coverage
```

---

## 🚀 Phase 4: 部署脚本

### 4.1 创建部署脚本

创建 `scripts/deploy/01-deploy-proxy.js`:

```javascript
const { ethers, upgrades } = require("hardhat");
const fs = require('fs');

async function main() {
    console.log("🚀 开始部署PredictionMarket UUPS代理...\n");

    const [deployer] = await ethers.getSigners();
    console.log("📝 部署账户:", deployer.address);
    console.log("💰 账户余额:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)), "BNB\n");

    // 配置
    const config = {
        kmarkToken: process.env.KMARK_TOKEN_ADDRESS,
        platformFeeWallet: process.env.PLATFORM_FEE_WALLET || deployer.address,
        network: hre.network.name
    };

    console.log("⚙️ 部署配置:");
    console.log("  - Network:", config.network);
    console.log("  - KMARK Token:", config.kmarkToken);
    console.log("  - Fee Wallet:", config.platformFeeWallet, "\n");

    // 部署
    console.log("📦 部署PredictionMarketV1...");
    const PredictionMarketV1 = await ethers.getContractFactory("PredictionMarketV1");
    const proxy = await upgrades.deployProxy(
        PredictionMarketV1,
        [config.kmarkToken, config.platformFeeWallet],
        { kind: 'uups', initializer: 'initialize' }
    );

    await proxy.waitForDeployment();
    const proxyAddress = await proxy.getAddress();
    const implAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);

    console.log("\n✅ 部署成功!");
    console.log("┌────────────────────────────────────────────────┐");
    console.log("│  📍 代理地址:", proxyAddress.padEnd(28), "│");
    console.log("│  🔧 实现合约:", implAddress.padEnd(28), "│");
    console.log("└────────────────────────────────────────────────┘\n");

    // 验证
    console.log("🔍 验证部署...");
    const version = await proxy.version();
    const owner = await proxy.owner();
    console.log("  ✓ 版本:", version);
    console.log("  ✓ Owner:", owner);

    // 保存
    const deployment = {
        network: config.network,
        proxy: proxyAddress,
        implementationV1: implAddress,
        deployer: deployer.address,
        timestamp: new Date().toISOString(),
        config: config
    };

    const deploymentPath = `./deployments/${config.network}-deployment.json`;
    fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));
    console.log("\n💾 部署信息已保存:", deploymentPath);

    // 验证合约
    if (config.network !== "hardhat" && config.network !== "localhost") {
        console.log("\n⏳ 等待6个区块后验证...");
        await proxy.deploymentTransaction().wait(6);

        try {
            await hre.run("verify:verify", {
                address: implAddress,
                constructorArguments: []
            });
            console.log("✅ 合约已验证");
        } catch (error) {
            console.log("⚠️ 验证失败:", error.message);
        }
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ 部署失败:", error);
        process.exit(1);
    });
```

### 4.2 创建升级脚本

创建 `scripts/upgrade/02-execute-upgrade.js`:

```javascript
const { ethers, upgrades } = require("hardhat");
const fs = require('fs');

async function main() {
    console.log("⬆️ 开始升级到PredictionMarketV2...\n");

    // 加载部署信息
    const deploymentPath = `./deployments/${hre.network.name}-deployment.json`;
    const deployment = JSON.parse(fs.readFileSync(deploymentPath));
    const proxyAddress = deployment.proxy;

    console.log("📍 代理地址:", proxyAddress);
    console.log("🔧 当前实现:", deployment.implementationV1, "\n");

    // 升级前检查
    const proxyV1 = await ethers.getContractAt("PredictionMarketV1", proxyAddress);
    const versionBefore = await proxyV1.version();
    const nextMarketIdBefore = await proxyV1.nextMarketId();

    console.log("📊 升级前:");
    console.log("  - 版本:", versionBefore);
    console.log("  - 市场ID:", nextMarketIdBefore.toString());

    // 存储布局验证
    console.log("\n📦 验证存储布局...");
    const PredictionMarketV2 = await ethers.getContractFactory("PredictionMarketV2");
    await upgrades.validateUpgrade(proxyAddress, PredictionMarketV2, { kind: 'uups' });
    console.log("  ✓ 兼容");

    // 执行升级
    console.log("\n⚡ 执行升级...");
    await upgrades.upgradeProxy(proxyAddress, PredictionMarketV2);
    const newImplAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
    console.log("  ✓ 完成");
    console.log("  ✓ 新实现:", newImplAddress);

    // 升级后验证
    const proxyV2 = await ethers.getContractAt("PredictionMarketV2", proxyAddress);
    const versionAfter = await proxyV2.version();
    const nextMarketIdAfter = await proxyV2.nextMarketId();

    console.log("\n📊 升级后:");
    console.log("  - 版本:", versionAfter);
    console.log("  - 市场ID:", nextMarketIdAfter.toString());

    // 数据完整性
    if (nextMarketIdBefore.toString() !== nextMarketIdAfter.toString()) {
        throw new Error("❌ 数据完整性检查失败!");
    }

    console.log("\n✅ 升级成功!");
    console.log("  版本:", versionBefore, "→", versionAfter);
    console.log("  代理地址不变:", proxyAddress);

    // 保存
    deployment.implementationV2 = newImplAddress;
    deployment.upgradedAt = new Date().toISOString();
    fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ 升级失败:", error);
        process.exit(1);
    });
```

---

## 🧪 Phase 5: 测试网验证

### 5.1 部署到测试网

```bash
# 设置环境变量
export KMARK_TOKEN_ADDRESS=0x...
export PLATFORM_FEE_WALLET=0x...

# 部署
npx hardhat run scripts/deploy/01-deploy-proxy.js --network bscTestnet

# 验证
npx hardhat verify --network bscTestnet <IMPLEMENTATION_ADDRESS>
```

### 5.2 功能测试

```bash
# 使用Hardhat控制台
npx hardhat console --network bscTestnet

# 交互测试
const proxy = await ethers.getContractAt("PredictionMarketV1", "PROXY_ADDRESS");
await proxy.version(); // "1.0.0"
await proxy.owner();
```

### 5.3 升级测试

```bash
# 执行升级
npx hardhat run scripts/upgrade/02-execute-upgrade.js --network bscTestnet

# 验证升级
const proxyV2 = await ethers.getContractAt("PredictionMarketV2", "PROXY_ADDRESS");
await proxyV2.version(); // "2.0.0"
```

---

## 🎯 Phase 6: 主网部署

### 6.1 预部署检查

```markdown
□ 测试网验证通过
□ 安全审计完成
□ Gas成本分析完成
□ 备份私钥
□ 准备足够BNB
□ 通知用户升级计划
```

### 6.2 主网部署

```bash
# 主网部署
npx hardhat run scripts/deploy/01-deploy-proxy.js --network bscMainnet

# 验证
npx hardhat verify --network bscMainnet <IMPLEMENTATION_ADDRESS>
```

### 6.3 部署后验证

```bash
# 验证合约状态
npx hardhat console --network bscMainnet

const proxy = await ethers.getContractAt("PredictionMarketV1", "PROXY_ADDRESS");
console.log("Version:", await proxy.version());
console.log("Owner:", await proxy.owner());
console.log("KMARK:", await proxy.kmarkToken());
```

---

## ✅ 完成检查清单

```markdown
部署完成清单:

□ 合约部署成功
□ 地址已验证
□ 功能测试通过
□ 权限配置正确
□ 文档已更新
□ 前端已更新地址
□ 用户已通知
□ 监控已配置
```

---

**文档版本**: 1.0.0
**最后更新**: 2025-11-29
**维护者**: PredictionMarket开发团队
