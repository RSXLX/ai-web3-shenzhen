# KMARK 代币信息

## 🪙 代币基本信息

| 项目 | 信息 |
|------|------|
| 代币名称 | KMarket Token |
| 代币符号 | KMARK |
| 精度 | 18 |
| 合约地址 (BSC 测试网) | `0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516` |
| 网络 | BSC Testnet (Binance Smart Chain Testnet) |
| Chain ID | 97 |
| 初始供应 | 1,000,000,000 KMARK (10亿) |
| 最大供应 | 10,000,000,000 KMARK (100亿) |

---

## 📱 如何在钱包中添加 KMARK 代币

### MetaMask

1. 打开 MetaMask,切换到 **BSC Testnet** 网络
2. 点击 **"Import tokens"** (导入代币)
3. 选择 **"Custom Token"** (自定义代币)
4. 填写以下信息:
   ```
   Token Contract Address: 0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516
   Token Symbol: KMARK
   Token Decimal: 18
   ```
5. 点击 **"Add Custom Token"**
6. 确认并点击 **"Import Tokens"**

### Trust Wallet

1. 打开 Trust Wallet
2. 切换到 BSC Testnet
3. 点击右上角搜索图标
4. 粘贴合约地址: `0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516`
5. 启用 KMARK 代币

### TokenPocket

1. 打开 TokenPocket
2. 选择 BSC Testnet
3. 点击 "+" 添加资产
4. 搜索或粘贴合约地址
5. 添加 KMARK

---

## 🌐 区块链浏览器链接

### BSCScan 测试网

**代币合约地址:**
```
https://testnet.bscscan.com/token/0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516
```

**查看持有者:**
```
https://testnet.bscscan.com/token/0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516#balances
```

**查看交易记录:**
```
https://testnet.bscscan.com/token/0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516#transfers
```

---

## 🔗 快速添加链接 (MetaMask Deep Link)

点击以下链接可直接在 MetaMask 中添加 KMARK 代币:

```
https://metamask.io/add-token/?address=0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516&symbol=KMARK&decimals=18&chainId=97
```

---

## 🛠️ 开发者信息

### 合约接口

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IKMARKToken {
    // 标准 ERC20 函数
    function name() external view returns (string memory);
    function symbol() external view returns (string memory);
    function decimals() external view returns (uint8);
    function totalSupply() external view returns (uint256);
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);

    // KMARK 特有函数
    function mint(address to, uint256 amount) external;
    function burn(uint256 amount) external;
    function batchTransfer(address[] calldata recipients, uint256[] calldata amounts) external returns (bool);
    function setPaused(bool _paused) external;

    // 查询函数
    function MAX_SUPPLY() external view returns (uint256);
    function paused() external view returns (bool);
    function owner() external view returns (address);
    function version() external pure returns (string memory);
}
```

### Web3.js 示例

```javascript
const Web3 = require('web3');
const web3 = new Web3('https://data-seed-prebsc-1-s1.binance.org:8545/');

const tokenAddress = '0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516';
const tokenABI = [...]; // 从 artifacts 获取 ABI

const contract = new web3.eth.Contract(tokenABI, tokenAddress);

// 查询余额
const balance = await contract.methods.balanceOf('0x...').call();
console.log('Balance:', web3.utils.fromWei(balance, 'ether'), 'KMARK');

// 查询总供应
const totalSupply = await contract.methods.totalSupply().call();
console.log('Total Supply:', web3.utils.fromWei(totalSupply, 'ether'), 'KMARK');
```

### Ethers.js 示例

```javascript
const { ethers } = require('ethers');

const provider = new ethers.JsonRpcProvider('https://data-seed-prebsc-1-s1.binance.org:8545/');
const tokenAddress = '0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516';
const tokenABI = [...]; // 从 artifacts 获取 ABI

const contract = new ethers.Contract(tokenAddress, tokenABI, provider);

// 查询余额
const balance = await contract.balanceOf('0x...');
console.log('Balance:', ethers.formatEther(balance), 'KMARK');

// 查询总供应
const totalSupply = await contract.totalSupply();
console.log('Total Supply:', ethers.formatEther(totalSupply), 'KMARK');
```

---

## 📊 代币经济模型

### 供应分配 (示例)

| 用途 | 数量 | 百分比 |
|------|------|--------|
| 初始流通 | 1,000,000,000 | 10% |
| 团队预留 | 2,000,000,000 | 20% |
| 生态激励 | 3,000,000,000 | 30% |
| 流动性挖矿 | 2,000,000,000 | 20% |
| 社区金库 | 2,000,000,000 | 20% |
| **总供应** | **10,000,000,000** | **100%** |

---

## 🔐 安全特性

- ✅ OpenZeppelin 标准库实现
- ✅ 铸造限制 (最大100亿枚)
- ✅ 紧急暂停机制
- ✅ 批量转账 Gas 优化
- ✅ 所有权转移和放弃功能
- ✅ 经过审计的代码库

---

## 📞 联系方式

- **项目**: KMarket
- **网站**: [待添加]
- **GitHub**: [待添加]
- **Twitter**: [待添加]
- **Discord**: [待添加]

---

## ⚠️ 免责声明

**测试网代币说明:**
- 这是部署在 BSC 测试网的代币
- 仅用于开发和测试目的
- 测试网代币没有实际价值
- 不可在主网使用

**主网部署注意事项:**
- 部署到主网前请进行充分测试
- 建议进行专业的安全审计
- 确保代币经济模型合理
- 做好风险管理和应急预案

---

**最后更新**: 2025-11-17
**版本**: 1.0.0
