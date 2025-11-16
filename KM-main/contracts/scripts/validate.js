const { ethers } = require("hardhat");
const fs = require("fs");
require("dotenv").config();

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
function arg(name, def) {
  const idx = process.argv.findIndex((x) => x === `--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return def;
}

async function main() {
  const provider = ethers.provider;
  const net = await provider.getNetwork();
  const chainId = Number(net.chainId);
  const bscscanBase = chainId === 97 ? "https://testnet.bscscan.com/tx/" : "https://bscscan.com/tx/";

  const adminPk = process.env.PRIVATE_KEY_ADMIN || process.env.PRIVATE_KEY;
  if (!adminPk) throw new Error("ERR_MISSING_ADMIN_PK");
  const userPk = process.env.PRIVATE_KEY_USER || process.env.PRIVATE_KEY_ADMIN || process.env.PRIVATE_KEY;
  if (!userPk) throw new Error("ERR_MISSING_USER_PK");
  const tokenAddr = process.env.KMARK_ADDR;
  const marketAddr = process.env.PREDICTION_MARKET_ADDR;
  if (!tokenAddr || !marketAddr) throw new Error("ERR_MISSING_CONTRACT_ADDR");

  const admin = new ethers.Wallet(adminPk, provider);
  const user = new ethers.Wallet(userPk, provider);

  const KMARKToken = await ethers.getContractFactory("KMARKToken");
  const PredictionMarket = await ethers.getContractFactory("PredictionMarket");
  const token = KMARKToken.attach(tokenAddr).connect(admin);
  const market = PredictionMarket.attach(marketAddr).connect(admin);

  const lead = Number(process.env.LEAD || arg("lead", "120"));
  const tail = Number(process.env.TAIL || arg("tail", "240"));
  const amountEth = process.env.AMOUNT || arg("amount", "1");
  const oddsBps = BigInt(process.env.ODDS || arg("odds", "250"));
  const slipBps = BigInt(process.env.SLIPPAGE || arg("slippage", "5"));
  const resOpt = String(process.env.RESULT || arg("result", "A")).toLowerCase();
  const resultMap = { a: 1, b: 2, draw: 3 };
  const settleCode = resultMap[resOpt] || 1;

  const report = { network: { name: net.name, chainId }, contracts: { token: tokenAddr, market: marketAddr }, accounts: { admin: admin.address, user: user.address }, steps: [] };

  const adminBnb = await provider.getBalance(admin.address);
  const userBnb = await provider.getBalance(user.address);
  report.balances = { admin_bnb: ethers.formatEther(adminBnb), user_bnb: ethers.formatEther(userBnb) };

  const need = ethers.parseEther("5");
  const userBal = await token.balanceOf(user.address);
  if (userBal < need) {
    const adminBal = await token.balanceOf(admin.address);
    if (adminBal >= need) {
      const tx = await token.transfer(user.address, need);
      const rc = await tx.wait();
      report.steps.push({ action: "transfer", hash: rc.hash, url: bscscanBase + rc.hash });
    } else {
      const owner = await token.owner();
      if (owner.toLowerCase() !== admin.address.toLowerCase()) throw new Error("ERR_NO_FUNDS_AND_NOT_OWNER");
      const tx = await token.mint(user.address, need);
      const rc = await tx.wait();
      report.steps.push({ action: "mint", hash: rc.hash, url: bscscanBase + rc.hash });
    }
  }

  const now = Math.floor(Date.now() / 1000);
  const startTime = BigInt(now + lead);
  const endTime = BigInt(now + lead + tail);
  const txCreate = await market.createMarket("Validation Match", "Auto", "TeamA", "TeamB", startTime, endTime);
  const rcCreate = await txCreate.wait();
  report.steps.push({ action: "create", hash: rcCreate.hash, url: bscscanBase + rcCreate.hash });

  const receipt = await provider.getTransactionReceipt(rcCreate.hash);
  const iface = market.interface;
  let marketId = 0n;
  for (const log of receipt.logs) {
    try {
      const parsed = iface.parseLog({ topics: log.topics, data: log.data });
      if (parsed && parsed.name === "MarketCreated") { marketId = parsed.args.marketId; break; }
    } catch {}
  }
  if (marketId === 0n) throw new Error("ERR_NO_MARKET_ID");
  report.marketId = marketId.toString();

  const cur1 = Math.floor(Date.now() / 1000);
  const incStart = Number(startTime) - cur1 + 1;
  if (incStart > 0) {
    await provider.send("evm_increaseTime", [incStart]);
    await provider.send("evm_mine", []);
  }
  const txActive = await market.updateMarketStatus(marketId, 1);
  const rcActive = await txActive.wait();
  report.steps.push({ action: "activate", hash: rcActive.hash, url: bscscanBase + rcActive.hash });

  const marketForUser = market.connect(user);
  const tokenForUser = token.connect(user);
  const amount = ethers.parseEther(amountEth);
  const txApprove = await tokenForUser.approve(marketAddr, amount);
  const rcApprove = await txApprove.wait();
  report.steps.push({ action: "approve", hash: rcApprove.hash, url: bscscanBase + rcApprove.hash, allowance: amount.toString() });
  const txBet = await marketForUser.placeBet(marketId, amount, 0, oddsBps, slipBps);
  const rcBet = await txBet.wait();
  report.steps.push({ action: "bet", hash: rcBet.hash, url: bscscanBase + rcBet.hash });

  const betReceipt = await provider.getTransactionReceipt(rcBet.hash);
  let orderId = 0n;
  for (const log of betReceipt.logs) {
    try {
      const parsed = iface.parseLog({ topics: log.topics, data: log.data });
      if (parsed && parsed.name === "BetPlaced") { orderId = parsed.args.orderId; break; }
    } catch {}
  }
  if (orderId === 0n) throw new Error("ERR_NO_ORDER_ID");
  report.orderId = orderId.toString();

  const cur2 = Math.floor(Date.now() / 1000);
  const incEnd = Number(endTime) - cur2 + 1;
  if (incEnd > 0) {
    await provider.send("evm_increaseTime", [incEnd]);
    await provider.send("evm_mine", []);
  }
  const txSettle = await market.settleMarket(marketId, settleCode);
  const rcSettle = await txSettle.wait();
  report.steps.push({ action: "settle", hash: rcSettle.hash, url: bscscanBase + rcSettle.hash, result: settleCode });

  const txClaim = await marketForUser.claimReward(orderId);
  const rcClaim = await txClaim.wait();
  report.steps.push({ action: "claim", hash: rcClaim.hash, url: bscscanBase + rcClaim.hash });

  const txWithdraw = await market.withdrawPlatformFee(marketId);
  const rcWithdraw = await txWithdraw.wait();
  report.steps.push({ action: "withdraw", hash: rcWithdraw.hash, url: bscscanBase + rcWithdraw.hash });

  const stats = await market.getMarketStats(marketId);
  report.stats = {
    totalBetsA: stats[0].toString(),
    totalBetsB: stats[1].toString(),
    totalAmountA: stats[2].toString(),
    totalAmountB: stats[3].toString(),
    totalOrders: stats[4].toString()
  };

  const m = await market.markets(marketId);
  const o = await market.orders(orderId);
  report.checks = {
    market_status: Number(m[7]) === 2,
    market_times: Number(m[5]) === Number(startTime) && Number(m[6]) === Number(endTime),
    order_settled: Boolean(o[10]) === true,
    order_claimed: Boolean(o[11]) === true,
    order_amount: o[3].toString() === amount.toString(),
    order_odds: o[4].toString() === oddsBps.toString()
  };

  const dir = "./validate-reports";
  fs.mkdirSync(dir, { recursive: true });
  const file = `${dir}/${chainId}_${Date.now()}.json`;
  fs.writeFileSync(file, JSON.stringify(report, null, 2));
  console.log("report:", file);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });