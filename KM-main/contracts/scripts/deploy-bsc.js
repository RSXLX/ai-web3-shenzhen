const { ethers } = require("hardhat")
const fs = require("fs")
async function main() {
  const [deployer] = await ethers.getSigners()
  const net = await ethers.provider.getNetwork()
  const tokenEnv = process.env.KMARK_ADDR
  let tokenAddress = tokenEnv || null
  let kmarkToken = null
  if (!tokenAddress) {
    const KMARKToken = await ethers.getContractFactory("KMARKToken")
    kmarkToken = await KMARKToken.deploy()
    await kmarkToken.waitForDeployment()
    tokenAddress = await kmarkToken.getAddress()
  }
  const PredictionMarket = await ethers.getContractFactory("PredictionMarket")
  const predictionMarket = await PredictionMarket.deploy(tokenAddress, deployer.address)
  await predictionMarket.waitForDeployment()
  const marketAddress = await predictionMarket.getAddress()
  const info = {
    network: net.name,
    chainId: Number(net.chainId),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {
      KMARKToken: tokenAddress,
      PredictionMarket: marketAddress
    }
  }
  fs.mkdirSync("./deployments", { recursive: true })
  const file = `./deployments/${net.name}_${Date.now()}.json`
  fs.writeFileSync(file, JSON.stringify(info, null, 2))
  console.log("KMARKToken:", tokenAddress)
  console.log("PredictionMarket:", marketAddress)
  console.log("Saved:", file)
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1) })