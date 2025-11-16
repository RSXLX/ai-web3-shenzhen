const { ethers } = require("hardhat");

async function main() {
  const kmark = process.env.KMARK_ADDR || "0xBfE0D6341E52345d5384D3DD4f106464A377D241";
  const pm = process.env.PM_ADDR || process.env.PREDICTION_MARKET_ADDR || "0x74D23a7602156e962a1F2f0C767c52464bA9606A";
  const recipient = process.env.RECIPIENT || "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";

  const [admin] = await ethers.getSigners();
  const net = await ethers.provider.getNetwork();

  const KMARKToken = await ethers.getContractFactory("KMARKToken");
  const token = KMARKToken.attach(kmark).connect(admin);

  const amount = ethers.parseEther("1");
  const part = ethers.parseEther("0.1");

  const mintTx = await token.mint(admin.address, amount);
  const mintRc = await mintTx.wait();

  const transferTx = await token.transfer(recipient, part);
  const transferRc = await transferTx.wait();

  const approveTx = await token.approve(pm, amount);
  const approveRc = await approveTx.wait();

  console.log(JSON.stringify({
    network: { name: net.name, chainId: Number(net.chainId) },
    kmark,
    pm,
    recipient,
    mintTxHash: mintRc.hash,
    transferTxHash: transferRc.hash,
    approveTxHash: approveRc.hash
  }, null, 2));
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });