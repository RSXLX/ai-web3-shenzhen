const { ethers } = require("hardhat");

async function main() {
  const kmark = process.env.KMARK_ADDR || "0xBfE0D6341E52345d5384D3DD4f106464A377D241";
  const recipient = process.env.RECIPIENT;
  const amountStr = process.env.AMOUNT || "2"; // 2 KMARK by default
  if (!recipient) throw new Error("Missing RECIPIENT env");

  const [admin] = await ethers.getSigners();
  const KMARKToken = await ethers.getContractFactory("KMARKToken");
  const token = KMARKToken.attach(kmark).connect(admin);

  const amount = ethers.parseEther(amountStr);
  const tx = await token.mint(recipient, amount);
  const rc = await tx.wait();
  console.log(JSON.stringify({ kmark, recipient, amount: amount.toString(), mintTxHash: rc.hash }, null, 2));
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });