const { ethers, upgrades } = require("hardhat");
const fs = require('fs');
const path = require('path');

/**
 * 部署PredictionMarket UUPS代理
 *
 * 功能:
 * 1. 部署PredictionMarketV1实现合约
 * 2. 部署UUPS代理并初始化
 * 3. 验证部署状态
 * 4. 保存部署信息
 * 5. (可选) 在区块链浏览器验证合约
 */

async function main() {
    console.log("════════════════════════════════════════════════════════════");
    console.log("🚀 开始部署PredictionMarket UUPS代理");
    console.log("════════════════════════════════════════════════════════════\n");

    // ============================================
    // 1. 环境检查
    // ============================================
    const [deployer] = await ethers.getSigners();
    const balance = await deployer.provider.getBalance(deployer.address);

    console.log("📝 部署配置信息:");
    console.log("  - 部署账户:", deployer.address);
    console.log("  - 账户余额:", ethers.formatEther(balance), "BNB");
    console.log("  - 网络名称:", hre.network.name);
    console.log("  - Chain ID:", (await deployer.provider.getNetwork()).chainId.toString());
    console.log();

    // 检查余额
    if (balance < ethers.parseEther("0.1")) {
        console.warn("⚠️ 警告: 账户余额较低,可能不足以完成部署");
    }

    // ============================================
    // 2. 配置参数
    // ============================================
    const config = {
        kmarkToken: process.env.KMARK_TOKEN_ADDRESS || "0x0000000000000000000000000000000000000000",
        platformFeeWallet: process.env.PLATFORM_FEE_WALLET || deployer.address,
        network: hre.network.name
    };

    console.log("⚙️ 合约参数:");
    console.log("  - KMARK Token:", config.kmarkToken);
    console.log("  - Fee Wallet:", config.platformFeeWallet);
    console.log();

    // 验证配置
    if (config.kmarkToken === "0x0000000000000000000000000000000000000000") {
        console.error("❌ 错误: 请设置KMARK_TOKEN_ADDRESS环境变量");
        process.exit(1);
    }

    // ============================================
    // 3. 部署实现合约
    // ============================================
    console.log("📦 正在部署PredictionMarketV1实现合约...");
    const PredictionMarketV1 = await ethers.getContractFactory("PredictionMarketV1");

    // ============================================
    // 4. 部署代理并初始化
    // ============================================
    console.log("🎯 正在部署UUPS代理并初始化...");

    const proxy = await upgrades.deployProxy(
        PredictionMarketV1,
        [config.kmarkToken, config.platformFeeWallet],
        {
            kind: 'uups',
            initializer: 'initialize',
            timeout: 0 // 不设超时
        }
    );

    await proxy.waitForDeployment();
    const proxyAddress = await proxy.getAddress();

    console.log("✅ 代理合约部署成功!");
    console.log();

    // ============================================
    // 5. 获取实现合约地址
    // ============================================
    const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
    const adminAddress = await upgrades.erc1967.getAdminAddress(proxyAddress);

    console.log("┌────────────────────────────────────────────────────────────┐");
    console.log("│  📍 代理地址 (用户交互):                                  │");
    console.log(`│  ${proxyAddress.padEnd(58)}│`);
    console.log("│                                                            │");
    console.log("│  🔧 实现合约地址 (V1):                                     │");
    console.log(`│  ${implementationAddress.padEnd(58)}│`);
    console.log("│                                                            │");
    console.log("│  🛡️ 管理员地址:                                            │");
    console.log(`│  ${adminAddress.padEnd(58)}│`);
    console.log("└────────────────────────────────────────────────────────────┘");
    console.log();

    // ============================================
    // 6. 验证部署状态
    // ============================================
    console.log("🔍 验证部署状态...");

    try {
        const version = await proxy.version();
        const owner = await proxy.owner();
        const kmark = await proxy.kmarkToken();
        const feeWallet = await proxy.platformFeeWallet();
        const feeRate = await proxy.defaultPlatformFeeRate();
        const paused = await proxy.paused();

        console.log("  ✓ 合约版本:", version);
        console.log("  ✓ 合约Owner:", owner);
        console.log("  ✓ KMARK代币:", kmark);
        console.log("  ✓ 费用钱包:", feeWallet);
        console.log("  ✓ 默认费率:", feeRate.toString(), "基点 (" + (Number(feeRate) / 100) + "%)");
        console.log("  ✓ 暂停状态:", paused);
        console.log();

        // 验证owner
        if (owner.toLowerCase() !== deployer.address.toLowerCase()) {
            console.warn("⚠️ 警告: Owner地址与部署者不匹配!");
        }

    } catch (error) {
        console.error("❌ 验证失败:", error.message);
    }

    // ============================================
    // 7. 保存部署信息
    // ============================================
    const deployment = {
        network: config.network,
        chainId: (await deployer.provider.getNetwork()).chainId.toString(),
        proxy: proxyAddress,
        implementationV1: implementationAddress,
        admin: adminAddress,
        deployer: deployer.address,
        deployedAt: new Date().toISOString(),
        blockNumber: (await deployer.provider.getBlockNumber()).toString(),
        config: {
            kmarkToken: config.kmarkToken,
            platformFeeWallet: config.platformFeeWallet
        },
        version: "1.0.0"
    };

    // 创建deployments目录
    const deploymentsDir = path.join(__dirname, '../../deployments');
    if (!fs.existsSync(deploymentsDir)) {
        fs.mkdirSync(deploymentsDir, { recursive: true });
    }

    const deploymentPath = path.join(deploymentsDir, `${config.network}-deployment.json`);
    fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));

    console.log("💾 部署信息已保存:");
    console.log("  ", deploymentPath);
    console.log();

    // ============================================
    // 8. 区块链浏览器验证
    // ============================================
    if (config.network !== "hardhat" && config.network !== "localhost") {
        console.log("⏳ 等待6个区块确认后验证合约...");

        try {
            await proxy.deploymentTransaction().wait(6);
            console.log("✅ 已确认6个区块");
            console.log();

            console.log("🔍 开始验证实现合约...");
            await hre.run("verify:verify", {
                address: implementationAddress,
                constructorArguments: []
            });
            console.log("✅ 实现合约已在区块链浏览器验证");

        } catch (error) {
            if (error.message.includes("Already Verified")) {
                console.log("ℹ️ 合约已经验证过");
            } else {
                console.log("⚠️ 自动验证失败:", error.message);
                console.log();
                console.log("请手动验证:");
                console.log("  npx hardhat verify --network", config.network, implementationAddress);
            }
        }
        console.log();
    }

    // ============================================
    // 9. 完成总结
    // ============================================
    console.log("════════════════════════════════════════════════════════════");
    console.log("✅ 部署成功完成!");
    console.log("════════════════════════════════════════════════════════════");
    console.log();
    console.log("📋 下一步操作:");
    console.log("  1. 保存代理地址:", proxyAddress);
    console.log("  2. 更新前端配置 (使用代理地址,不是实现合约地址)");
    console.log("  3. 配置KMARK代币授权");
    console.log("  4. 测试基本功能 (创建市场、投注)");
    console.log();
    console.log("🔧 升级命令:");
    console.log("  npm run uups:upgrade");
    console.log();

    return deployment;
}

// 执行部署
main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("\n❌ 部署失败:");
        console.error(error);
        process.exit(1);
    });
