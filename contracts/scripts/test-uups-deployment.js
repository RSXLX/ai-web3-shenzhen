const { ethers } = require("hardhat");

/**
 * UUPS PredictionMarketV1 部署测试脚本
 *
 * 测试功能:
 * 1. 合约基本信息验证
 * 2. 市场创建功能
 * 3. 查询功能
 * 4. 权限控制
 */

async function main() {
    console.log("═══════════════════════════════════════════════════════════");
    console.log("🧪 UUPS PredictionMarketV1 功能测试");
    console.log("═══════════════════════════════════════════════════════════\n");

    // ============================================
    // 1. 加载部署信息
    // ============================================
    const deploymentInfo = require('../deployments/bscTestnet-deployment.json');
    const proxyAddress = deploymentInfo.proxy;
    const kmarkTokenAddress = deploymentInfo.config.kmarkToken;

    console.log("📋 测试配置:");
    console.log("  - 代理地址:", proxyAddress);
    console.log("  - KMARK代币:", kmarkTokenAddress);
    console.log("  - 网络:", deploymentInfo.network);
    console.log();

    // ============================================
    // 2. 连接合约
    // ============================================
    const [owner] = await ethers.getSigners();
    console.log("👤 测试账户:");
    console.log("  - Owner:", owner.address);
    console.log();

    const PredictionMarket = await ethers.getContractFactory("PredictionMarketV1");
    const market = PredictionMarket.attach(proxyAddress);

    const KMARKToken = await ethers.getContractAt("KMARKToken", kmarkTokenAddress);

    let testResults = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // ============================================
    // 测试 1: 合约基本信息验证
    // ============================================
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("📝 测试 1: 合约基本信息验证");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    try {
        const version = await market.version();
        const contractOwner = await market.owner();
        const kmark = await market.kmarkToken();
        const feeWallet = await market.platformFeeWallet();
        const feeRate = await market.defaultPlatformFeeRate();
        const paused = await market.paused();

        console.log("✓ 版本:", version);
        console.log("✓ Owner:", contractOwner);
        console.log("✓ KMARK代币:", kmark);
        console.log("✓ 费用钱包:", feeWallet);
        console.log("✓ 默认费率:", feeRate.toString(), "基点");
        console.log("✓ 暂停状态:", paused);

        if (version === "1.0.0" && contractOwner === owner.address && kmark === kmarkTokenAddress) {
            testResults.passed++;
            testResults.tests.push({ name: "合约基本信息验证", status: "✅ 通过" });
            console.log("\n✅ 测试通过");
        } else {
            throw new Error("基本信息验证失败");
        }
    } catch (error) {
        testResults.failed++;
        testResults.tests.push({ name: "合约基本信息验证", status: "❌ 失败", error: error.message });
        console.log("\n❌ 测试失败:", error.message);
    }
    console.log();

    // ============================================
    // 测试 2: 市场创建功能
    // ============================================
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("📝 测试 2: 市场创建功能");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    try {
        const now = Math.floor(Date.now() / 1000);
        const startTime = now + 3600; // 1小时后开始
        const endTime = now + 7200;   // 2小时后结束

        const tx = await market.createMarket(
            "测试市场: BTC价格预测",
            "预测2025年BTC价格是否会突破10万美元大关",
            "BTC价格将超过100,000 USD",
            "BTC价格不会超过100,000 USD",
            startTime,
            endTime
        );

        const receipt = await tx.wait();
        console.log("✓ 交易哈希:", receipt.hash);
        console.log("✓ Gas使用:", receipt.gasUsed.toString());

        // 查找MarketCreated事件
        const event = receipt.logs.find(log => {
            try {
                return market.interface.parseLog(log).name === 'MarketCreated';
            } catch {
                return false;
            }
        });

        if (event) {
            const parsedEvent = market.interface.parseLog(event);
            const marketId = parsedEvent.args.marketId;
            console.log("✓ 市场ID:", marketId.toString());
            console.log("✓ 标题:", parsedEvent.args.title);

            testResults.passed++;
            testResults.tests.push({
                name: "市场创建功能",
                status: "✅ 通过",
                marketId: marketId.toString()
            });
            console.log("\n✅ 测试通过");
        } else {
            throw new Error("未找到MarketCreated事件");
        }
    } catch (error) {
        testResults.failed++;
        testResults.tests.push({ name: "市场创建功能", status: "❌ 失败", error: error.message });
        console.log("\n❌ 测试失败:", error.message);
    }
    console.log();

    // ============================================
    // 测试 3: 市场查询功能
    // ============================================
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("📝 测试 3: 市场查询功能");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    try {
        const marketId = 1;
        const marketInfo = await market.markets(marketId);
        const stats = await market.getMarketStats(marketId);

        console.log("✓ 市场ID:", marketId);
        console.log("✓ 标题:", marketInfo.title);
        console.log("✓ 描述:", marketInfo.description);
        console.log("✓ 选项A:", marketInfo.optionA);
        console.log("✓ 选项B:", marketInfo.optionB);
        console.log("✓ 状态:", ["Pending", "Active", "Ended", "Settled", "Cancelled"][marketInfo.status]);
        console.log("✓ 总投注额:", ethers.formatEther(stats.totalBets), "KMARK");
        console.log("✓ 选项A投注:", ethers.formatEther(stats.totalBetsA), "KMARK");
        console.log("✓ 选项B投注:", ethers.formatEther(stats.totalBetsB), "KMARK");

        if (marketInfo.title.includes("测试市场")) {
            testResults.passed++;
            testResults.tests.push({ name: "市场查询功能", status: "✅ 通过" });
            console.log("\n✅ 测试通过");
        } else {
            throw new Error("查询结果不匹配");
        }
    } catch (error) {
        testResults.failed++;
        testResults.tests.push({ name: "市场查询功能", status: "❌ 失败", error: error.message });
        console.log("\n❌ 测试失败:", error.message);
    }
    console.log();

    // ============================================
    // 测试 4: 赔率计算功能
    // ============================================
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("📝 测试 4: 赔率计算功能");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    try {
        const marketId = 1;
        const stats = await market.getMarketStats(marketId);

        console.log("✓ 市场ID:", marketId);
        console.log("✓ 当前赔率A:", Number(stats.oddsA) / 1000);
        console.log("✓ 当前赔率B:", Number(stats.oddsB) / 1000);
        console.log("✓ 参与人数:", stats.totalParticipants.toString());

        // 检查统计数据结构
        if (stats.totalBets !== undefined && stats.oddsA !== undefined && stats.oddsB !== undefined) {
            testResults.passed++;
            testResults.tests.push({ name: "市场统计功能", status: "✅ 通过" });
            console.log("\n✅ 测试通过");
        } else {
            throw new Error("统计数据结构不完整");
        }
    } catch (error) {
        testResults.failed++;
        testResults.tests.push({ name: "赔率计算功能", status: "❌ 失败", error: error.message });
        console.log("\n❌ 测试失败:", error.message);
    }
    console.log();

    // ============================================
    // 测试 5: Owner权限验证
    // ============================================
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("📝 测试 5: Owner权限验证");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    try {
        // Owner应该能够调用管理函数
        const currentPausedStatus = await market.paused();
        console.log("✓ 当前暂停状态:", currentPausedStatus);
        console.log("✓ Owner可以查询合约状态");

        // 验证owner地址匹配
        const contractOwner = await market.owner();
        if (contractOwner === owner.address) {
            console.log("✓ Owner地址验证通过");
            testResults.passed++;
            testResults.tests.push({ name: "Owner权限验证", status: "✅ 通过" });
            console.log("\n✅ 测试通过");
        } else {
            throw new Error("Owner地址不匹配");
        }
    } catch (error) {
        testResults.failed++;
        testResults.tests.push({ name: "Owner权限验证", status: "❌ 失败", error: error.message });
        console.log("\n❌ 测试失败:", error.message);
    }
    console.log();

    // ============================================
    // 测试总结
    // ============================================
    console.log("═══════════════════════════════════════════════════════════");
    console.log("📊 测试总结");
    console.log("═══════════════════════════════════════════════════════════\n");

    console.log(`总测试数: ${testResults.passed + testResults.failed}`);
    console.log(`✅ 通过: ${testResults.passed}`);
    console.log(`❌ 失败: ${testResults.failed}`);
    console.log(`通过率: ${((testResults.passed / (testResults.passed + testResults.failed)) * 100).toFixed(1)}%`);
    console.log();

    console.log("详细结果:");
    testResults.tests.forEach((test, index) => {
        console.log(`${index + 1}. ${test.name}: ${test.status}`);
        if (test.error) {
            console.log(`   错误: ${test.error}`);
        }
        if (test.marketId) {
            console.log(`   市场ID: ${test.marketId}`);
        }
        if (test.odds) {
            console.log(`   赔率: ${test.odds}`);
        }
    });
    console.log();

    if (testResults.failed === 0) {
        console.log("🎉 所有测试通过!");
    } else {
        console.log("⚠️ 部分测试失败,请检查问题");
        process.exit(1);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("\n❌ 测试执行失败:");
        console.error(error);
        process.exit(1);
    });
