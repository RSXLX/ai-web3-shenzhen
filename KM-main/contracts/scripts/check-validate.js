const { ethers } = require("hardhat");
require("dotenv").config();

async function main() {
  const tokenAddr = process.env.KMARK_ADDR;
  const marketAddr = process.env.PREDICTION_MARKET_ADDR;
  if (!tokenAddr || !marketAddr) throw new Error("Missing KMARK_ADDR or PREDICTION_MARKET_ADDR");

  const PredictionMarket = await ethers.getContractFactory("PredictionMarket");
  const market = PredictionMarket.attach(marketAddr);

  const nextId = await market.nextMarketId();
  const lastId = nextId - 1n;
  console.log("nextMarketId:", nextId.toString());
  if (lastId > 0) {
    const m = await market.markets(lastId);
    console.log("lastMarket:", {
      id: m[0].toString(),
      title: m[1],
      optionA: m[3],
      optionB: m[4],
      startTime: Number(m[5]),
      endTime: Number(m[6]),
      status: Number(m[7]),
      result: Number(m[8])
    });
    const stats = await market.getMarketStats(lastId);
    console.log("stats:", {
      totalBetsA: stats[0].toString(),
      totalBetsB: stats[1].toString(),
      totalAmountA: stats[2].toString(),
      totalAmountB: stats[3].toString(),
      totalOrders: stats[4].toString()
    });
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });