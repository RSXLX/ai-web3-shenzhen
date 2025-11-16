const { ethers } = require("hardhat");
const fs = require("fs");

async function main() {
  const tokenAddress = process.env.TOKEN_ADDR;
  if (!tokenAddress) throw new Error("Missing TOKEN_ADDR env");
  const [deployer] = await ethers.getSigners();
  const net = await ethers.provider.getNetwork();
  const PredictionMarket = await ethers.getContractFactory("PredictionMarket");
  const market = await PredictionMarket.deploy(tokenAddress, deployer.address);
  await market.waitForDeployment();
  const marketAddress = await market.getAddress();
  const info = {
    network: net.name,
    chainId: Number(net.chainId),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: { KMARKToken: tokenAddress, PredictionMarket: marketAddress },
  };
  fs.mkdirSync("./deployments", { recursive: true });
  const file = `./deployments/${net.name}_market_${Date.now()}.json`;
  fs.writeFileSync(file, JSON.stringify(info, null, 2));
  console.log("PredictionMarket:", marketAddress);
  console.log("Saved:", file);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });