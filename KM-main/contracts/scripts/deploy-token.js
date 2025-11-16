const { ethers } = require("hardhat");
const fs = require("fs");

async function main() {
  const [deployer] = await ethers.getSigners();
  const net = await ethers.provider.getNetwork();
  const KMARKToken = await ethers.getContractFactory("KMARKToken");
  const token = await KMARKToken.deploy();
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  const info = {
    network: net.name,
    chainId: Number(net.chainId),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: { KMARKToken: tokenAddress },
  };
  fs.mkdirSync("./deployments", { recursive: true });
  const file = `./deployments/${net.name}_token_${Date.now()}.json`;
  fs.writeFileSync(file, JSON.stringify(info, null, 2));
  console.log("KMARKToken:", tokenAddress);
  console.log("Saved:", file);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });