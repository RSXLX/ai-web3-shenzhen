# KMarket 换链指南

本文档记录 KMarket 项目从一条 EVM 链迁移到另一条 EVM 链的完整流程。

## 一、换链清单

### 1. 合约部署

| 文件                          | 修改内容           |
| ----------------------------- | ------------------ |
| `contracts/hardhat.config.js` | 添加目标链网络配置 |
| `contracts/.env`              | 配置私钥和 RPC     |

**部署命令：**

```bash
cd contracts
npm install
npx hardhat run scripts/deploy.js --network <目标网络名>
```

### 2. 后端配置

| 文件                                   | 修改内容                                                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `apps/backend/.env`                    | `RPC_URL`, `CHAIN_ID`, `CONTRACT_ADDRESS`, `TOKEN_ADDRESS`, `ADMIN_PRIVATE_KEY`, `USER_ALLOWED_CHAIN_IDS` |
| `apps/backend/src/routes/user_auth.rs` | 修改 `wallet_login` 和 `is_allowed_chain` 中的链 ID 校验                                                  |

### 3. 前端配置

| 文件                                       | 修改内容                                              |
| ------------------------------------------ | ----------------------------------------------------- |
| `apps/web/src/config/web3modal.ts`         | 修改 chains 数组中的链定义                            |
| `apps/web/src/utils/wallet.ts`             | 修改 `switchChain` 和 `isSupportedChain` 函数         |
| `apps/web/src/stores/user.ts`              | 修改登录时的链 ID 校验                                |
| `apps/web/src/api/auth.ts`                 | 修改错误提示信息                                      |
| `apps/web/src/components/Web3Wallet.vue`   | 修改链监听和默认 chainId                              |
| `apps/web/src/components/WalletButton.vue` | 修改 networkClass/networkName/networkShort 和登录校验 |
| `apps/web/.env`                            | 配置 `VITE_TOKEN_ADDRESS`, `VITE_PLATFORM_ADDRESS`    |

---

## 二、常见问题

### 问题 1：`RPC_URL not found`

**原因：** 后端 `.env` 中变量名拼写错误（如 `FRONTENDRPC_URL`）。  
**解决：** 确保变量名为 `RPC_URL`。

### 问题 2：`Invalid private key`

**原因：** 私钥缺少 `0x` 前缀。  
**解决：** `ADMIN_PRIVATE_KEY=0x...`

### 问题 3：合约名冲突 (`fully qualified name`)

**原因：** `contracts/legacy/` 中存在同名合约。  
**解决：** 在 `deploy.js` 中使用完整路径：

```javascript
ethers.getContractFactory("contracts/PredictionMarket.sol:PredictionMarket");
```

### 问题 4：用户登录失败 (`unsupported_chain`)

**原因：** 后端 `user_auth.rs` 中的链 ID 校验未更新。  
**解决：** 同时修改 `wallet_login` 函数和 `is_allowed_chain` 函数。

---

## 三、HashKey Chain Testnet 配置示例

```javascript
// hardhat.config.js
hashKeyTestnet: {
  url: "https://testnet.hsk.xyz",
  chainId: 133,
  accounts: [process.env.PRIVATE_KEY],
}
```

```typescript
// web3modal.ts
const hashKeyTestnet = {
  chainId: 133,
  name: "HashKey Chain Testnet",
  currency: "HSK",
  explorerUrl: "https://testnet-explorer.hsk.xyz",
  rpcUrl: "https://testnet.hsk.xyz",
};
```

```bash
# backend .env
RPC_URL=https://testnet.hsk.xyz
CHAIN_ID=133
```
