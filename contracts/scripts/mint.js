const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

/**
 * KMARKToken Mint 脚本
 *
 * 功能: 铸造 KMARK 代币到指定钱包地址
 *
 * 使用方法:
 * 1. 交互式运行: npx hardhat run scripts/mint.js --network bscTestnet
 * 2. 命令行参数: RECIPIENT=0x... AMOUNT=1000 npx hardhat run scripts/mint.js --network bscTestnet
 * 3. 批量 mint: npx hardhat run scripts/mint.js --network bscTestnet --batch
 */

// ============================================
// 配置区域
// ============================================

// 从环境变量读取配置
const RECIPIENT = process.env.RECIPIENT; // 接收地址
const AMOUNT = process.env.AMOUNT;       // mint 数量(不含精度)

// 批量 mint 配置示例
const BATCH_RECIPIENTS = [
  // { address: "0x...", amount: "1000" },
  // { address: "0x...", amount: "5000" },
];

// ============================================
// 辅助函数
// ============================================

/**
 * 获取最新的部署信息
 * @param {string} networkName - 网络名称 (bscTestnet, bscMainnet, localhost)
 */
function getLatestDeployment(networkName) {
  const deploymentsDir = path.join(__dirname, "../deployments");

  if (!fs.existsSync(deploymentsDir)) {
    throw new Error("部署信息目录不存在");
  }

  // 根据网络名称筛选部署文件
  const files = fs.readdirSync(deploymentsDir)
    .filter(f => f.endsWith(".json") && f.startsWith(networkName))
    .sort()
    .reverse();

  if (files.length === 0) {
    throw new Error(`未找到 ${networkName} 网络的部署信息文件`);
  }

  const latestFile = files[0];
  const deploymentPath = path.join(deploymentsDir, latestFile);
  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf-8"));

  // 不在这里输出,在 main 函数中统一输出
  return deployment;
}

/**
 * 验证地址格式
 */
function isValidAddress(address) {
  return ethers.isAddress(address);
}

/**
 * 格式化数量显示
 */
function formatAmount(amount) {
  return ethers.formatEther(amount);
}

/**
 * 交互式获取 mint 参数
 */
async function getInteractiveParams() {
  const readline = require("readline").createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (query) => new Promise((resolve) => readline.question(query, resolve));

  console.log("\n📝 请输入 mint 参数:");

  const recipient = await question("接收地址 (0x...): ");
  if (!isValidAddress(recipient)) {
    throw new Error("无效的接收地址");
  }

  const amount = await question("mint 数量 (例如: 1000): ");
  const amountNum = parseFloat(amount);
  if (isNaN(amountNum) || amountNum <= 0) {
    throw new Error("无效的 mint 数量");
  }

  readline.close();

  return { recipient, amount: amountNum.toString() };
}

// ============================================
// 主函数 - 单次 mint
// ============================================

async function mintSingle(tokenContract, recipient, amount) {
  console.log("\n=========================================");
  console.log("执行单次 Mint");
  console.log("=========================================");

  // 验证参数
  if (!isValidAddress(recipient)) {
    throw new Error("无效的接收地址: " + recipient);
  }

  const amountNum = parseFloat(amount);
  if (isNaN(amountNum) || amountNum <= 0) {
    throw new Error("无效的 mint 数量: " + amount);
  }

  const mintAmount = ethers.parseEther(amount);

  // 检查合约状态
  const currentSupply = await tokenContract.totalSupply();
  const maxSupply = await tokenContract.MAX_SUPPLY();
  const afterSupply = currentSupply + mintAmount;

  console.log("\n📊 当前状态:");
  console.log("  当前总供应:", formatAmount(currentSupply), "KMARK");
  console.log("  最大供应:", formatAmount(maxSupply), "KMARK");
  console.log("  mint 后总供应:", formatAmount(afterSupply), "KMARK");
  console.log("  剩余可 mint:", formatAmount(maxSupply - afterSupply), "KMARK");

  // 检查是否超过最大供应
  if (afterSupply > maxSupply) {
    throw new Error("mint 数量超过最大供应限制");
  }

  // 显示 mint 信息
  console.log("\n💰 Mint 信息:");
  console.log("  接收地址:", recipient);
  console.log("  mint 数量:", formatAmount(mintAmount), "KMARK");

  // 执行 mint
  console.log("\n⏳ 正在执行 mint 交易...");
  const tx = await tokenContract.mint(recipient, mintAmount);

  console.log("  交易哈希:", tx.hash);
  console.log("  等待确认...");

  const receipt = await tx.wait();

  console.log("\n✅ Mint 成功!");
  console.log("  区块号:", receipt.blockNumber);
  console.log("  Gas 消耗:", receipt.gasUsed.toString());

  // 验证余额
  const balance = await tokenContract.balanceOf(recipient);
  console.log("  接收者余额:", formatAmount(balance), "KMARK");

  return receipt;
}

// ============================================
// 主函数 - 批量 mint
// ============================================

async function mintBatch(tokenContract, recipients) {
  console.log("\n=========================================");
  console.log("执行批量 Mint");
  console.log("=========================================");

  if (!recipients || recipients.length === 0) {
    throw new Error("批量 mint 列表为空");
  }

  console.log("\n📋 批量 mint 列表 (" + recipients.length + " 个地址):");

  let totalAmount = BigInt(0);
  const mintList = [];

  // 验证并准备数据
  for (let i = 0; i < recipients.length; i++) {
    const { address, amount } = recipients[i];

    if (!isValidAddress(address)) {
      throw new Error(`无效的地址 [${i}]: ${address}`);
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      throw new Error(`无效的数量 [${i}]: ${amount}`);
    }

    const mintAmount = ethers.parseEther(amount);
    totalAmount += mintAmount;

    mintList.push({ address, amount: mintAmount });
    console.log(`  ${i + 1}. ${address} → ${formatAmount(mintAmount)} KMARK`);
  }

  console.log("\n📊 总计: " + formatAmount(totalAmount) + " KMARK");

  // 检查总供应限制
  const currentSupply = await tokenContract.totalSupply();
  const maxSupply = await tokenContract.MAX_SUPPLY();
  const afterSupply = currentSupply + totalAmount;

  console.log("\n📊 供应检查:");
  console.log("  当前总供应:", formatAmount(currentSupply), "KMARK");
  console.log("  mint 后总供应:", formatAmount(afterSupply), "KMARK");
  console.log("  最大供应:", formatAmount(maxSupply), "KMARK");

  if (afterSupply > maxSupply) {
    throw new Error("批量 mint 总量超过最大供应限制");
  }

  // 逐个执行 mint
  console.log("\n⏳ 开始批量 mint...");
  const results = [];

  for (let i = 0; i < mintList.length; i++) {
    const { address, amount } = mintList[i];

    console.log(`\n[${i + 1}/${mintList.length}] Mint to ${address}...`);

    try {
      const tx = await tokenContract.mint(address, amount);
      console.log("  交易哈希:", tx.hash);

      const receipt = await tx.wait();
      console.log("  ✅ 成功 (区块:", receipt.blockNumber + ")");

      results.push({
        address,
        amount: formatAmount(amount),
        success: true,
        txHash: tx.hash,
      });
    } catch (error) {
      console.log("  ❌ 失败:", error.message);
      results.push({
        address,
        amount: formatAmount(amount),
        success: false,
        error: error.message,
      });
    }
  }

  // 输出结果摘要
  console.log("\n=========================================");
  console.log("批量 Mint 结果");
  console.log("=========================================");

  const successCount = results.filter(r => r.success).length;
  const failCount = results.length - successCount;

  console.log(`✅ 成功: ${successCount}/${results.length}`);
  console.log(`❌ 失败: ${failCount}/${results.length}`);

  if (failCount > 0) {
    console.log("\n失败详情:");
    results.filter(r => !r.success).forEach(r => {
      console.log(`  ${r.address}: ${r.error}`);
    });
  }

  return results;
}

// ============================================
// 主入口
// ============================================

async function main() {
  console.log("=========================================");
  console.log("KMARKToken Mint 脚本");
  console.log("=========================================\n");

  // 获取当前网络信息
  const network = await ethers.provider.getNetwork();
  const networkName = network.name;

  console.log("🌐 当前网络:", networkName);
  console.log("🆔 Chain ID:", network.chainId.toString());

  // 获取部署信息
  const deployment = getLatestDeployment(networkName);
  const tokenAddress = deployment.contracts.KMARKToken.address;

  console.log("🏦 合约地址:", tokenAddress);

  // 获取签名者
  const [signer] = await ethers.getSigners();
  console.log("👤 执行账户:", signer.address);
  console.log("💰 账户余额:", formatAmount(await ethers.provider.getBalance(signer.address)), "BNB");

  // 连接合约
  const tokenContract = await ethers.getContractAt("KMARKToken", tokenAddress);

  // 验证权限
  const owner = await tokenContract.owner();
  console.log("🔑 合约所有者:", owner);

  if (signer.address.toLowerCase() !== owner.toLowerCase()) {
    throw new Error("当前账户不是合约所有者,无法执行 mint");
  }

  // 检查是否为批量模式
  const isBatch = process.argv.includes("--batch");

  if (isBatch) {
    // 批量 mint
    if (BATCH_RECIPIENTS.length === 0) {
      throw new Error("批量 mint 列表为空,请在脚本中配置 BATCH_RECIPIENTS");
    }
    await mintBatch(tokenContract, BATCH_RECIPIENTS);
  } else {
    // 单次 mint
    let recipient = RECIPIENT;
    let amount = AMOUNT;

    // 如果没有环境变量,使用交互式输入
    if (!recipient || !amount) {
      const params = await getInteractiveParams();
      recipient = params.recipient;
      amount = params.amount;
    }

    await mintSingle(tokenContract, recipient, amount);
  }

  console.log("\n=========================================");
  console.log("✅ 所有操作完成");
  console.log("=========================================\n");
}

// 错误处理
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ 错误:", error.message);
    console.error("\n详细信息:", error);
    process.exit(1);
  });
