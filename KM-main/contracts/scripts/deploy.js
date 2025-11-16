const { ethers } = require("hardhat");
require("dotenv").config();

/**
 * KMarket合约部署脚本
 *
 * 部署顺序:
 * 1. KMARKToken - BEP-20代币合约
 * 2. PredictionMarket - 预测市场核心合约
 *
 * 部署后会自动配置初始参数并输出部署信息
 */
async function main() {
  console.log("=========================================");
  console.log("KMarket 合约部署开始");
  console.log("=========================================\n");

  // 获取部署账户
  const [deployer] = await ethers.getSigners();
  console.log("部署账户:", deployer.address);
  console.log("账户余额:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "BNB\n");

  // 读取环境变量配置
  const INITIAL_PLATFORM_FEE_RATE = process.env.INITIAL_PLATFORM_FEE_RATE || "200"; // 2%
  const INITIAL_MIN_BET_AMOUNT = process.env.INITIAL_MIN_BET_AMOUNT || ethers.parseEther("1"); // 1 KMARK

  // ============================================
  // 步骤 1: 部署 KMARKToken
  // ============================================
  console.log("1. 部署 KMARKToken 合约...");
  const KMARKToken = await ethers.getContractFactory("KMARKToken");
  const kmarkToken = await KMARKToken.deploy();
  await kmarkToken.waitForDeployment();

  const tokenAddress = await kmarkToken.getAddress();
  console.log("✅ KMARKToken 部署成功!");
  console.log("   合约地址:", tokenAddress);
  console.log("   代币名称:", await kmarkToken.name());
  console.log("   代币符号:", await kmarkToken.symbol());
  console.log("   初始供应:", ethers.formatEther(await kmarkToken.totalSupply()), "KMARK");
  console.log("   最大供应:", ethers.formatEther(await kmarkToken.MAX_SUPPLY()), "KMARK\n");

  // ============================================
  // 步骤 2: 部署 PredictionMarket
  // ============================================
  console.log("2. 部署 PredictionMarket 合约...");
  const PredictionMarket = await ethers.getContractFactory("PredictionMarket");
  const predictionMarket = await PredictionMarket.deploy(tokenAddress, deployer.address);
  await predictionMarket.waitForDeployment();

  const marketAddress = await predictionMarket.getAddress();
  console.log("✅ PredictionMarket 部署成功!");
  console.log("   合约地址:", marketAddress);
  console.log("   关联代币:", await predictionMarket.kmarkToken());
  console.log("   平台费率:", await predictionMarket.defaultPlatformFeeRate(), "basis points\n");

  // ============================================
  // 步骤 3: 初始化配置 (可选)
  // ============================================
  console.log("3. 配置初始参数...");

  // 设置平台费率 (如果环境变量与默认值不同)
  const currentFeeRate = await predictionMarket.defaultPlatformFeeRate();
  if (currentFeeRate.toString() !== INITIAL_PLATFORM_FEE_RATE) {
    console.log("   设置平台费率:", INITIAL_PLATFORM_FEE_RATE, "basis points");
    const setFeeRateTx = await predictionMarket.setDefaultPlatformFeeRate(INITIAL_PLATFORM_FEE_RATE);
    await setFeeRateTx.wait();
    console.log("   ✅ 平台费率已更新");
  }

  // 设置投注金额限制 (如果环境变量与默认值不同，保持当前最大值)
  const currentMinBet = await predictionMarket.minBetAmount();
  const currentMaxBet = await predictionMarket.maxBetAmount();
  if (currentMinBet.toString() !== INITIAL_MIN_BET_AMOUNT.toString()) {
    console.log("   设置投注限制: 最小", ethers.formatEther(INITIAL_MIN_BET_AMOUNT), "KMARK | 最大", ethers.formatEther(currentMaxBet), "KMARK");
    const setBetLimitsTx = await predictionMarket.setBetLimits(INITIAL_MIN_BET_AMOUNT, currentMaxBet);
    await setBetLimitsTx.wait();
    console.log("   ✅ 投注金额限制已更新");
  }

  console.log("✅ 初始化配置完成\n");

  // ============================================
  // 步骤 4: 输出部署摘要
  // ============================================
  console.log("=========================================");
  console.log("部署摘要");
  console.log("=========================================");
  console.log("网络:", (await ethers.provider.getNetwork()).name);
  console.log("Chain ID:", (await ethers.provider.getNetwork()).chainId);
  console.log("\n合约地址:");
  console.log("  KMARKToken:       ", tokenAddress);
  console.log("  PredictionMarket: ", marketAddress);
  console.log("\n部署账户:", deployer.address);
  console.log("剩余余额:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "BNB");
  console.log("\n配置参数:");
  console.log("  平台费率:", await predictionMarket.defaultPlatformFeeRate(), "basis points");
  console.log("  最小下注:", ethers.formatEther(await predictionMarket.minBetAmount()), "KMARK");
  console.log("=========================================");

  // ============================================
  // 步骤 5: 保存部署信息到文件
  // ============================================
  const fs = require("fs");
  const deploymentInfo = {
    network: (await ethers.provider.getNetwork()).name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {
      KMARKToken: {
        address: tokenAddress,
        name: await kmarkToken.name(),
        symbol: await kmarkToken.symbol(),
        decimals: 18,
        initialSupply: ethers.formatEther(await kmarkToken.totalSupply()),
        maxSupply: ethers.formatEther(await kmarkToken.MAX_SUPPLY()),
      },
      PredictionMarket: {
        address: marketAddress,
        tokenAddress: tokenAddress,
        platformFeeRate: Number(await predictionMarket.defaultPlatformFeeRate()),
        minBetAmount: ethers.formatEther(await predictionMarket.minBetAmount()),
      },
    },
  };

  const outputPath = `./deployments/${(await ethers.provider.getNetwork()).name}_${Date.now()}.json`;
  fs.mkdirSync("./deployments", { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(deploymentInfo, null, 2));
  console.log("\n✅ 部署信息已保存:", outputPath);

  // ============================================
  // 步骤 6: 验证提示
  // ============================================
  console.log("\n=========================================");
  console.log("后续步骤");
  console.log("=========================================");
  console.log("1. 验证合约 (BSCScan):");
  console.log("   npx hardhat verify --network", (await ethers.provider.getNetwork()).name, tokenAddress);
  console.log("   npx hardhat verify --network", (await ethers.provider.getNetwork()).name, marketAddress, tokenAddress);
  console.log("\n2. 前端配置:");
  console.log("   更新前端配置文件中的合约地址");
  console.log("   KMARKToken:", tokenAddress);
  console.log("   PredictionMarket:", marketAddress);
  console.log("=========================================\n");
}

// 错误处理
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ 部署失败:", error);
    process.exit(1);
  });
