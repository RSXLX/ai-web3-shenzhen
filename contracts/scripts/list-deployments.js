const fs = require("fs");
const path = require("path");

/**
 * 列出所有部署记录
 *
 * 用法:
 *   node scripts/list-deployments.js
 *   node scripts/list-deployments.js --network bscTestnet
 *   node scripts/list-deployments.js --latest
 */

const deploymentsDir = path.join(__dirname, "..", "deployments");

function formatDate(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function listDeployments(options = {}) {
  if (!fs.existsSync(deploymentsDir)) {
    console.log("❌ deployments 目录不存在");
    return;
  }

  const files = fs.readdirSync(deploymentsDir)
    .filter(f => f.endsWith(".json"))
    .sort()
    .reverse();

  if (files.length === 0) {
    console.log("📭 没有找到部署记录");
    return;
  }

  const deployments = files.map(file => {
    const content = fs.readFileSync(path.join(deploymentsDir, file), "utf8");
    return { file, data: JSON.parse(content) };
  });

  // 过滤网络
  let filtered = deployments;
  if (options.network) {
    filtered = deployments.filter(d => d.data.network === options.network);
  }

  // 只显示最新的
  if (options.latest) {
    filtered = filtered.slice(0, 1);
  }

  console.log("\n" + "=".repeat(70));
  console.log("📋 部署记录列表");
  console.log("=".repeat(70) + "\n");

  filtered.forEach((deployment, index) => {
    const { file, data } = deployment;

    console.log(`[${index + 1}] ${file}`);
    console.log(`    网络: ${data.network} (Chain ID: ${data.chainId})`);
    console.log(`    时间: ${formatDate(data.timestamp)}`);
    console.log(`    模式: ${data.deploymentMode}`);
    console.log(`    部署账户: ${data.deployer}`);
    console.log("    合约地址:");

    if (data.contracts.KMARKToken) {
      const token = data.contracts.KMARKToken;
      const badge = token.deployedInThisSession ? "✅ 新部署" : "📌 已存在";
      console.log(`      KMARKToken: ${token.address} ${badge}`);
    }

    if (data.contracts.PredictionMarket) {
      const market = data.contracts.PredictionMarket;
      const badge = market.deployedInThisSession ? "✅ 新部署" : "📌 已存在";
      console.log(`      PredictionMarket: ${market.address} ${badge}`);
      console.log(`        平台费率: ${market.platformFeeRate} bps (${market.platformFeeRate / 100}%)`);
      console.log(`        最小下注: ${market.minBetAmount} KMARK`);
    }

    console.log("");
  });

  console.log("=".repeat(70));
  console.log(`共 ${filtered.length} 条记录\n`);

  // 显示最新部署的合约地址
  if (filtered.length > 0 && options.latest) {
    const latest = filtered[0].data;
    console.log("📍 最新部署地址:");
    if (latest.contracts.KMARKToken) {
      console.log(`   NEXT_PUBLIC_KMARK_ADDR=${latest.contracts.KMARKToken.address}`);
    }
    if (latest.contracts.PredictionMarket) {
      console.log(`   NEXT_PUBLIC_BSC_MARKET_ADDR=${latest.contracts.PredictionMarket.address}`);
    }
    console.log("");
  }
}

// 解析命令行参数
const args = process.argv.slice(2);
const options = {};

args.forEach(arg => {
  if (arg === "--latest") {
    options.latest = true;
  } else if (arg.startsWith("--network=")) {
    options.network = arg.split("=")[1];
  } else if (arg === "--network" && args[args.indexOf(arg) + 1]) {
    options.network = args[args.indexOf(arg) + 1];
  }
});

listDeployments(options);
