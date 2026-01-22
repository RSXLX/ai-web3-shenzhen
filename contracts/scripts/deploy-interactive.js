const { ethers } = require("hardhat");
const readline = require("readline");
require("dotenv").config();

/**
 * KMarket 交互式部署脚本
 *
 * 功能:
 * 1. 选择性部署: Token / Market / Both
 * 2. 交互式输入 Token 地址 (仅部署 Market 时)
 * 3. 配置验证和确认
 * 4. 详细的部署日志
 */

// 创建交互式输入接口
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

// Promise 包装的输入函数
function question(query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

// 验证以太坊地址格式
function isValidAddress(address) {
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

// 显示欢迎界面
function showWelcome() {
  console.log("\n" + "=".repeat(50));
  console.log("🚀 KMarket 交互式部署工具");
  console.log("=".repeat(50) + "\n");
}

// 显示部署选项菜单
async function showDeploymentMenu() {
  console.log("请选择部署模式:\n");
  console.log("  [1] 只部署 KMARKToken");
  console.log("  [2] 只部署 PredictionMarket");
  console.log("  [3] 部署全部 (KMARKToken + PredictionMarket)");
  console.log("");

  let choice;
  while (true) {
    choice = await question("请输入选择 (1/2/3): ");
    if (["1", "2", "3"].includes(choice)) {
      return choice;
    }
    console.log("❌ 无效选择,请输入 1, 2 或 3");
  }
}

// 输入并验证 Token 地址
async function getTokenAddress() {
  console.log("\n需要输入已部署的 KMARKToken 合约地址:");

  let tokenAddress;
  while (true) {
    tokenAddress = await question("KMARKToken 地址: ");

    if (isValidAddress(tokenAddress)) {
      // 验证地址是否有代码部署
      const code = await ethers.provider.getCode(tokenAddress);
      if (code === "0x") {
        console.log("❌ 该地址没有部署合约,请重新输入");
        continue;
      }

      // 尝试验证是否为 ERC20 合约
      try {
        const token = await ethers.getContractAt("KMARKToken", tokenAddress);
        const symbol = await token.symbol();
        const name = await token.name();
        console.log(`✅ 找到合约: ${name} (${symbol})`);
        return tokenAddress;
      } catch (error) {
        console.log("⚠️  警告: 无法验证为 KMARKToken 合约,是否继续? (y/n)");
        const confirm = await question("继续使用此地址? (y/n): ");
        if (confirm.toLowerCase() === "y") {
          return tokenAddress;
        }
      }
    } else {
      console.log("❌ 无效的以太坊地址格式,请重新输入");
    }
  }
}

// 显示配置确认
async function confirmDeployment(config) {
  console.log("\n" + "=".repeat(50));
  console.log("📋 部署配置确认");
  console.log("=".repeat(50));
  console.log(`网络: ${config.network}`);
  console.log(`Chain ID: ${config.chainId}`);
  console.log(`部署账户: ${config.deployer}`);
  console.log(`账户余额: ${config.balance} BNB`);
  console.log("");
  console.log("部署内容:");
  if (config.deployToken) {
    console.log("  ✓ KMARKToken");
  }
  if (config.deployMarket) {
    console.log("  ✓ PredictionMarket");
    if (config.existingTokenAddress) {
      console.log(`    关联 Token: ${config.existingTokenAddress}`);
    }
  }
  console.log("");
  console.log("配置参数:");
  console.log(`  平台费率: ${config.platformFeeRate} basis points (${config.platformFeeRate / 100}%)`);
  console.log(`  最小下注: ${ethers.formatEther(config.minBetAmount)} KMARK`);
  console.log("=".repeat(50) + "\n");

  const confirm = await question("确认部署? (y/n): ");
  return confirm.toLowerCase() === "y";
}

// 部署 KMARKToken
async function deployToken() {
  console.log("\n📦 部署 KMARKToken 合约...");
  const KMARKToken = await ethers.getContractFactory("KMARKToken");
  const kmarkToken = await KMARKToken.deploy();
  await kmarkToken.waitForDeployment();

  const tokenAddress = await kmarkToken.getAddress();
  console.log("✅ KMARKToken 部署成功!");
  console.log(`   合约地址: ${tokenAddress}`);
  console.log(`   代币名称: ${await kmarkToken.name()}`);
  console.log(`   代币符号: ${await kmarkToken.symbol()}`);
  console.log(`   初始供应: ${ethers.formatEther(await kmarkToken.totalSupply())} KMARK`);
  console.log(`   最大供应: ${ethers.formatEther(await kmarkToken.MAX_SUPPLY())} KMARK`);

  return { address: tokenAddress, contract: kmarkToken };
}

// 部署 PredictionMarket
async function deployMarket(tokenAddress, deployerAddress, config) {
  console.log("\n🎯 部署 PredictionMarket 合约...");
  const PredictionMarket = await ethers.getContractFactory("PredictionMarket");
  const predictionMarket = await PredictionMarket.deploy(tokenAddress, deployerAddress);
  await predictionMarket.waitForDeployment();

  const marketAddress = await predictionMarket.getAddress();
  console.log("✅ PredictionMarket 部署成功!");
  console.log(`   合约地址: ${marketAddress}`);

  try {
    console.log(`   关联代币: ${await predictionMarket.kmarkToken()}`);
    console.log(`   平台钱包: ${await predictionMarket.platformFeeWallet()}`);
    console.log(`   默认费率: ${await predictionMarket.defaultPlatformFeeRate()} basis points`);
  } catch (error) {
    console.log(`   ⚠️  无法读取合约详细信息: ${error.message}`);
  }

  // 配置初始参数
  console.log("\n⚙️  配置初始参数...");

  try {
    const currentFeeRate = await predictionMarket.defaultPlatformFeeRate();
    if (currentFeeRate.toString() !== config.platformFeeRate.toString()) {
      console.log(`   设置平台费率: ${config.platformFeeRate} basis points`);
      const tx = await predictionMarket.setDefaultPlatformFeeRate(config.platformFeeRate);
      await tx.wait();
      console.log("   ✅ 平台费率已更新");
    }

    const currentMinBet = await predictionMarket.minBetAmount();
    if (currentMinBet.toString() !== config.minBetAmount.toString()) {
      console.log(`   设置最小下注: ${ethers.formatEther(config.minBetAmount)} KMARK`);
      const tx = await predictionMarket.setMinBetAmount(config.minBetAmount);
      await tx.wait();
      console.log("   ✅ 最小下注金额已更新");
    }
  } catch (error) {
    console.log(`   ⚠️  配置参数时出错: ${error.message}`);
    console.log("   💡 请手动配置合约参数");
  }

  return { address: marketAddress, contract: predictionMarket };
}

// 保存部署信息
function saveDeploymentInfo(config, results) {
  const fs = require("fs");

  const deploymentInfo = {
    network: config.network,
    chainId: config.chainId,
    deployer: config.deployer,
    timestamp: new Date().toISOString(),
    deploymentMode: config.deploymentMode,
    contracts: {},
  };

  if (results.token) {
    deploymentInfo.contracts.KMARKToken = {
      address: results.token.address,
      deployedInThisSession: true,
    };
  } else if (config.existingTokenAddress) {
    deploymentInfo.contracts.KMARKToken = {
      address: config.existingTokenAddress,
      deployedInThisSession: false,
    };
  }

  if (results.market) {
    deploymentInfo.contracts.PredictionMarket = {
      address: results.market.address,
      tokenAddress: results.token?.address || config.existingTokenAddress,
      platformFeeRate: config.platformFeeRate,
      minBetAmount: ethers.formatEther(config.minBetAmount),
      deployedInThisSession: true,
    };
  }

  const outputPath = `./deployments/${config.network}_${Date.now()}.json`;
  fs.mkdirSync("./deployments", { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(deploymentInfo, null, 2));

  return outputPath;
}

// 显示部署摘要
function showSummary(config, results, outputPath) {
  console.log("\n" + "=".repeat(50));
  console.log("✅ 部署完成!");
  console.log("=".repeat(50));
  console.log(`网络: ${config.network}`);
  console.log(`Chain ID: ${config.chainId}`);
  console.log("");
  console.log("部署的合约:");

  if (results.token) {
    console.log(`  KMARKToken: ${results.token.address}`);
  } else if (config.existingTokenAddress) {
    console.log(`  KMARKToken (已存在): ${config.existingTokenAddress}`);
  }

  if (results.market) {
    console.log(`  PredictionMarket: ${results.market.address}`);
  }

  console.log("");
  console.log(`部署信息已保存: ${outputPath}`);
  console.log("=".repeat(50));

  // 显示后续步骤
  console.log("\n📝 后续步骤:");
  console.log("\n1. 验证合约 (BSCScan):");

  if (results.token) {
    console.log(`   npx hardhat verify --network ${config.network} ${results.token.address}`);
  }

  if (results.market) {
    const tokenAddr = results.token?.address || config.existingTokenAddress;
    console.log(`   npx hardhat verify --network ${config.network} ${results.market.address} ${tokenAddr}`);
  }

  console.log("\n2. 更新前端配置:");
  if (results.token) {
    console.log(`   NEXT_PUBLIC_KMARK_ADDR=${results.token.address}`);
  }
  if (results.market) {
    console.log(`   NEXT_PUBLIC_BSC_MARKET_ADDR=${results.market.address}`);
  }

  console.log("\n" + "=".repeat(50) + "\n");
}

// 主函数
async function main() {
  try {
    showWelcome();

    // 获取部署账户信息
    const [deployer] = await ethers.getSigners();
    const network = await ethers.provider.getNetwork();
    const balance = await ethers.provider.getBalance(deployer.address);

    console.log(`📡 连接到网络: ${network.name} (Chain ID: ${network.chainId})`);
    console.log(`👤 部署账户: ${deployer.address}`);
    console.log(`💰 账户余额: ${ethers.formatEther(balance)} BNB\n`);

    // 检查余额
    if (balance === 0n) {
      console.log("❌ 错误: 账户余额为 0,无法部署合约");
      rl.close();
      return;
    }

    // 选择部署模式
    const choice = await showDeploymentMenu();

    let shouldDeployToken = false;
    let shouldDeployMarket = false;
    let existingTokenAddress = null;
    let deploymentMode = "";

    switch (choice) {
      case "1":
        shouldDeployToken = true;
        deploymentMode = "token-only";
        break;
      case "2":
        shouldDeployMarket = true;
        deploymentMode = "market-only";
        existingTokenAddress = await getTokenAddress();
        break;
      case "3":
        shouldDeployToken = true;
        shouldDeployMarket = true;
        deploymentMode = "full";
        break;
    }

    // 读取配置参数
    const platformFeeRate = process.env.INITIAL_PLATFORM_FEE_RATE || "100"; // 1%
    const minBetAmount = process.env.INITIAL_MIN_BET_AMOUNT || ethers.parseEther("1");

    // 准备配置对象
    const config = {
      network: network.name,
      chainId: Number(network.chainId),
      deployer: deployer.address,
      balance: ethers.formatEther(balance),
      deployToken: shouldDeployToken,
      deployMarket: shouldDeployMarket,
      existingTokenAddress,
      deploymentMode,
      platformFeeRate,
      minBetAmount,
    };

    // 确认部署
    const confirmed = await confirmDeployment(config);
    if (!confirmed) {
      console.log("\n❌ 部署已取消");
      rl.close();
      return;
    }

    // 执行部署
    console.log("\n🚀 开始部署...");
    const results = {};

    if (shouldDeployToken) {
      results.token = await deployToken();
    }

    if (shouldDeployMarket) {
      const tokenAddr = results.token?.address || existingTokenAddress;
      results.market = await deployMarket(tokenAddr, deployer.address, config);
    }

    // 保存部署信息
    const outputPath = saveDeploymentInfo(config, results);

    // 显示摘要
    showSummary(config, results, outputPath);

  } catch (error) {
    console.error("\n❌ 部署失败:", error.message);
    throw error;
  } finally {
    rl.close();
  }
}

// 错误处理
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n💥 致命错误:", error);
    process.exit(1);
  });
