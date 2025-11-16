const { run } = require("hardhat");
require("dotenv").config();

/**
 * 合约验证脚本
 *
 * 在BSCScan上验证已部署的合约源代码
 * 使用方式: node scripts/verify.js <network> <contract_address> [constructor_args...]
 */
async function main() {
  const args = process.argv.slice(2);

  let network = args[0] || process.env.VERIFY_NETWORK || "bscTestnet";
  let contractAddress = args[1] || process.env.VERIFY_CONTRACT_ADDRESS || "";
  let constructorArgs = args.slice(2);
  if (constructorArgs.length === 0 && process.env.VERIFY_ARGS_JSON) {
    try { constructorArgs = JSON.parse(process.env.VERIFY_ARGS_JSON); } catch {}
  }
  if (!contractAddress) {
    console.error("缺少合约地址，设置 VERIFY_CONTRACT_ADDRESS 或传参");
    process.exit(1);
  }

  

  console.log("=========================================");
  console.log("BSCScan 合约验证");
  console.log("=========================================");
  console.log("网络:", network);
  console.log("合约地址:", contractAddress);
  console.log("构造参数:", constructorArgs.length > 0 ? constructorArgs : "无");
  console.log("=========================================\n");

  try {
    console.log("开始验证合约...");

    await run("verify:verify", {
      address: contractAddress,
      constructorArguments: constructorArgs,
    });

    console.log("\n✅ 合约验证成功!");
    console.log(`查看地址: https://${network === "bscTestnet" ? "testnet." : ""}bscscan.com/address/${contractAddress}#code`);
  } catch (error) {
    if (error.message.includes("Already Verified")) {
      console.log("\n⚠️  合约已经验证过了");
      console.log(`查看地址: https://${network === "bscTestnet" ? "testnet." : ""}bscscan.com/address/${contractAddress}#code`);
    } else {
      console.error("\n❌ 验证失败:", error.message);
      throw error;
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("错误:", error);
    process.exit(1);
  });
