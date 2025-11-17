const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

/**
 * PredictionMarket 创建市场脚本
 *
 * 功能: 创建新的预测市场
 *
 * 使用方法:
 * 1. 交互式: npx hardhat run scripts/create_market.js --network bscTestnet
 * 2. 环境变量: 配置 .env 后运行
 * 3. 批量创建: 使用 --batch 参数
 */

// ============================================
// 配置区域
// ============================================

// 从环境变量读取配置
const MARKET_TITLE = process.env.MARKET_TITLE;
const MARKET_DESCRIPTION = process.env.MARKET_DESCRIPTION;
const OPTION_A = process.env.OPTION_A;
const OPTION_B = process.env.OPTION_B;
const START_TIME = process.env.START_TIME; // Unix timestamp
const END_TIME = process.env.END_TIME;     // Unix timestamp

// 批量创建市场配置示例
const BATCH_MARKETS = [
  // {
  //   title: "比特币价格预测",
  //   description: "预测比特币是否超过10万美元",
  //   optionA: "是",
  //   optionB: "否",
  //   startTime: Math.floor(Date.now() / 1000) + 3600,  // 1小时后
  //   endTime: Math.floor(Date.now() / 1000) + 86400,   // 24小时后
  // },
];

// ============================================
// 辅助函数
// ============================================

/**
 * 获取最新的部署信息
 */
function getLatestDeployment(networkName) {
  const deploymentsDir = path.join(__dirname, "../deployments");

  if (!fs.existsSync(deploymentsDir)) {
    throw new Error("部署信息目录不存在");
  }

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

  return deployment;
}

/**
 * 格式化时间戳
 */
function formatTimestamp(timestamp) {
  if (!timestamp || timestamp == 0) return "未设置";

  return new Date(Number(timestamp) * 1000).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
}

/**
 * 计算市场持续时间
 */
function calculateDuration(startTime, endTime) {
  const duration = endTime - startTime;
  const hours = Math.floor(duration / 3600);
  const minutes = Math.floor((duration % 3600) / 60);

  if (hours > 24) {
    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    return `${days}天${remainingHours}小时`;
  }

  return `${hours}小时${minutes}分钟`;
}

/**
 * 验证市场参数
 */
function validateMarketParams(params) {
  const { title, optionA, optionB, startTime, endTime } = params;

  if (!title || title.trim().length === 0) {
    throw new Error("市场标题不能为空");
  }

  if (!optionA || optionA.trim().length === 0) {
    throw new Error("选项A不能为空");
  }

  if (!optionB || optionB.trim().length === 0) {
    throw new Error("选项B不能为空");
  }

  const now = Math.floor(Date.now() / 1000);

  if (startTime < now) {
    throw new Error("开始时间不能早于当前时间");
  }

  if (endTime <= startTime) {
    throw new Error("结束时间必须晚于开始时间");
  }

  const duration = endTime - startTime;
  if (duration < 3600) { // 最少1小时
    throw new Error("市场持续时间至少需要1小时");
  }

  return true;
}

/**
 * 交互式获取市场参数
 */
async function getInteractiveParams() {
  const readline = require("readline").createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (query) => new Promise((resolve) => readline.question(query, resolve));

  console.log("\n📝 请输入市场参数:");

  const title = await question("市场标题: ");
  const description = await question("市场描述 (可选): ");
  const optionA = await question("选项A: ");
  const optionB = await question("选项B: ");

  console.log("\n⏰ 设置市场时间:");
  console.log("提示: 输入数字表示从现在开始的小时数");

  const startHours = await question("开始时间 (几小时后, 默认1): ");
  const durationHours = await question("持续时间 (小时, 默认24): ");

  readline.close();

  const startTime = Math.floor(Date.now() / 1000) + (parseInt(startHours) || 1) * 3600;
  const endTime = startTime + (parseInt(durationHours) || 24) * 3600;

  return {
    title: title.trim(),
    description: description.trim(),
    optionA: optionA.trim(),
    optionB: optionB.trim(),
    startTime,
    endTime,
  };
}

// ============================================
// 主函数 - 单个市场创建
// ============================================

async function createSingleMarket(marketContract, params) {
  console.log("\n=========================================");
  console.log("创建预测市场");
  console.log("=========================================");

  // 验证参数
  validateMarketParams(params);

  const { title, description, optionA, optionB, startTime, endTime } = params;

  // 显示市场信息
  console.log("\n📊 市场信息:");
  console.log("  标题:", title);
  if (description) {
    console.log("  描述:", description);
  }
  console.log("  选项A:", optionA);
  console.log("  选项B:", optionB);

  console.log("\n⏰ 时间设置:");
  console.log("  开始时间:", formatTimestamp(startTime));
  console.log("  结束时间:", formatTimestamp(endTime));
  console.log("  持续时间:", calculateDuration(startTime, endTime));

  // 获取当前配置
  const platformFeeRate = await marketContract.defaultPlatformFeeRate();
  const minBet = await marketContract.minBetAmount();

  console.log("\n⚙️ 市场配置:");
  console.log("  平台费率:", platformFeeRate.toString(), "basis points", `(${Number(platformFeeRate) / 100}%)`);
  console.log("  最小投注:", ethers.formatEther(minBet), "KMARK");

  // 执行创建
  console.log("\n⏳ 正在创建市场...");

  const tx = await marketContract.createMarket(
    title,
    description,
    optionA,
    optionB,
    startTime,
    endTime
  );

  console.log("  交易哈希:", tx.hash);
  console.log("  等待确认...");

  const receipt = await tx.wait();

  console.log("\n✅ 市场创建成功!");
  console.log("  区块号:", receipt.blockNumber);
  console.log("  Gas 消耗:", receipt.gasUsed.toString());

  // 从事件中获取市场ID
  const event = receipt.logs.find(
    log => log.topics[0] === marketContract.interface.getEvent("MarketCreated").topicHash
  );

  if (event) {
    const decodedEvent = marketContract.interface.decodeEventLog(
      "MarketCreated",
      event.data,
      event.topics
    );
    const marketId = decodedEvent.marketId;

    console.log("\n🎯 市场详情:");
    console.log("  市场ID:", marketId.toString());

    // 查询市场信息验证
    const market = await marketContract.markets(marketId);
    console.log("  状态:", ["Pending", "Active", "Settled", "Cancelled"][market.status]);
    console.log("  创建时间:", formatTimestamp(Number(market.createdAt)));

    return { marketId, receipt };
  }

  return { receipt };
}

// ============================================
// 主函数 - 批量创建市场
// ============================================

async function createBatchMarkets(marketContract, marketsList) {
  console.log("\n=========================================");
  console.log("批量创建预测市场");
  console.log("=========================================");

  if (!marketsList || marketsList.length === 0) {
    throw new Error("批量创建列表为空");
  }

  console.log("\n📋 批量创建列表 (" + marketsList.length + " 个市场):");

  // 验证所有市场参数
  for (let i = 0; i < marketsList.length; i++) {
    const market = marketsList[i];
    console.log(`\n[${i + 1}] ${market.title}`);
    console.log(`    选项: ${market.optionA} vs ${market.optionB}`);
    console.log(`    时间: ${formatTimestamp(market.startTime)} ~ ${formatTimestamp(market.endTime)}`);

    try {
      validateMarketParams(market);
    } catch (error) {
      throw new Error(`市场 [${i + 1}] 验证失败: ${error.message}`);
    }
  }

  // 逐个创建市场
  console.log("\n⏳ 开始批量创建...");
  const results = [];

  for (let i = 0; i < marketsList.length; i++) {
    const market = marketsList[i];

    console.log(`\n[${i + 1}/${marketsList.length}] 创建: ${market.title}`);

    try {
      const tx = await marketContract.createMarket(
        market.title,
        market.description || "",
        market.optionA,
        market.optionB,
        market.startTime,
        market.endTime
      );

      console.log("  交易哈希:", tx.hash);

      const receipt = await tx.wait();

      // 从事件中获取市场ID
      const event = receipt.logs.find(
        log => log.topics[0] === marketContract.interface.getEvent("MarketCreated").topicHash
      );

      let marketId = null;
      if (event) {
        const decodedEvent = marketContract.interface.decodeEventLog(
          "MarketCreated",
          event.data,
          event.topics
        );
        marketId = decodedEvent.marketId.toString();
      }

      console.log("  ✅ 成功 (市场ID:", marketId, ", 区块:", receipt.blockNumber + ")");

      results.push({
        title: market.title,
        marketId,
        success: true,
        txHash: tx.hash,
      });
    } catch (error) {
      console.log("  ❌ 失败:", error.message);
      results.push({
        title: market.title,
        success: false,
        error: error.message,
      });
    }
  }

  // 输出结果摘要
  console.log("\n=========================================");
  console.log("批量创建结果");
  console.log("=========================================");

  const successCount = results.filter(r => r.success).length;
  const failCount = results.length - successCount;

  console.log(`✅ 成功: ${successCount}/${results.length}`);
  console.log(`❌ 失败: ${failCount}/${results.length}`);

  if (successCount > 0) {
    console.log("\n成功创建的市场:");
    results.filter(r => r.success).forEach((r, i) => {
      console.log(`  ${i + 1}. ${r.title} (ID: ${r.marketId})`);
    });
  }

  if (failCount > 0) {
    console.log("\n失败详情:");
    results.filter(r => !r.success).forEach(r => {
      console.log(`  ${r.title}: ${r.error}`);
    });
  }

  return results;
}

// ============================================
// 主入口
// ============================================

async function main() {
  console.log("=========================================");
  console.log("PredictionMarket 创建市场脚本");
  console.log("=========================================\n");

  // 获取当前网络信息
  const network = await ethers.provider.getNetwork();
  const networkName = network.name;

  console.log("🌐 当前网络:", networkName);
  console.log("🆔 Chain ID:", network.chainId.toString());

  // 获取部署信息
  const deployment = getLatestDeployment(networkName);
  const marketAddress = deployment.contracts.PredictionMarket.address;

  console.log("🏦 合约地址:", marketAddress);

  // 获取签名者
  const [signer] = await ethers.getSigners();
  console.log("👤 执行账户:", signer.address);

  // 连接合约
  const marketContract = await ethers.getContractAt("PredictionMarket", marketAddress);

  // 验证权限
  const owner = await marketContract.owner();
  console.log("🔑 合约所有者:", owner);

  if (signer.address.toLowerCase() !== owner.toLowerCase()) {
    throw new Error("当前账户不是合约所有者,无法创建市场");
  }

  // 检查暂停状态
  const paused = await marketContract.paused();
  if (paused) {
    throw new Error("合约已暂停,无法创建市场");
  }

  // 检查是否为批量模式
  const isBatch = process.argv.includes("--batch");

  if (isBatch) {
    // 批量创建
    if (BATCH_MARKETS.length === 0) {
      throw new Error("批量创建列表为空,请在脚本中配置 BATCH_MARKETS");
    }
    await createBatchMarkets(marketContract, BATCH_MARKETS);
  } else {
    // 单个创建
    let params = {
      title: MARKET_TITLE,
      description: MARKET_DESCRIPTION,
      optionA: OPTION_A,
      optionB: OPTION_B,
      startTime: START_TIME ? parseInt(START_TIME) : null,
      endTime: END_TIME ? parseInt(END_TIME) : null,
    };

    // 如果没有环境变量,使用交互式输入
    if (!params.title || !params.optionA || !params.optionB || !params.startTime || !params.endTime) {
      params = await getInteractiveParams();
    }

    await createSingleMarket(marketContract, params);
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
