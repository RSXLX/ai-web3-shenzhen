const { ethers, upgrades } = require("hardhat");
const fs = require('fs');
const path = require('path');

/**
 * 升级PredictionMarket到V2
 *
 * 功能:
 * 1. 加载部署信息
 * 2. 验证存储布局兼容性
 * 3. 升级前状态检查
 * 4. 执行升级
 * 5. 升级后验证
 * 6. 测试V2新增功能
 */

async function main() {
    console.log("════════════════════════════════════════════════════════════");
    console.log("⬆️ 开始升级到PredictionMarketV2");
    console.log("════════════════════════════════════════════════════════════\n");

    // ============================================
    // 1. 加载部署信息
    // ============================================
    const network = hre.network.name;
    const deploymentPath = path.join(__dirname, '../../deployments', `${network}-deployment.json`);

    if (!fs.existsSync(deploymentPath)) {
        console.error("❌ 错误: 找不到部署文件");
        console.error("   路径:", deploymentPath);
        console.error("\n请先运行部署脚本:");
        console.error("   npm run uups:deploy\n");
        process.exit(1);
    }

    const deployment = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));
    const proxyAddress = deployment.proxy;

    console.log("📍 升级信息:");
    console.log("  - 代理地址:", proxyAddress);
    console.log("  - 当前实现:", deployment.implementationV1);
    console.log("  - 网络:", network);
    console.log();

    // ============================================
    // 2. 升级前状态检查
    // ============================================
    console.log("🔍 升级前状态检查...");

    const proxyV1 = await ethers.getContractAt("PredictionMarketV1", proxyAddress);

    try {
        const versionBefore = await proxyV1.version();
        const ownerBefore = await proxyV1.owner();
        const nextMarketIdBefore = await proxyV1.nextMarketId();
        const nextOrderIdBefore = await proxyV1.nextOrderId();
        const pausedBefore = await proxyV1.paused();

        console.log("  ✓ 当前版本:", versionBefore);
        console.log("  ✓ Owner:", ownerBefore);
        console.log("  ✓ 下一个市场ID:", nextMarketIdBefore.toString());
        console.log("  ✓ 下一个订单ID:", nextOrderIdBefore.toString());
        console.log("  ✓ 暂停状态:", pausedBefore);
        console.log();

        // 保存状态用于后续验证
        const stateBefore = {
            version: versionBefore,
            owner: ownerBefore,
            nextMarketId: nextMarketIdBefore.toString(),
            nextOrderId: nextOrderIdBefore.toString(),
            paused: pausedBefore
        };

        // ============================================
        // 3. 存储布局验证
        // ============================================
        console.log("📦 验证存储布局兼容性...");

        const PredictionMarketV2 = await ethers.getContractFactory("PredictionMarketV2");

        try {
            await upgrades.validateUpgrade(proxyAddress, PredictionMarketV2, {
                kind: 'uups'
            });
            console.log("  ✓ 存储布局兼容");
            console.log("  ✓ 可以安全升级");
            console.log();
        } catch (error) {
            console.error("  ❌ 存储布局不兼容!");
            console.error("     ", error.message);
            console.error("\n⚠️ 升级中止,请检查存储布局设计\n");
            process.exit(1);
        }

        // ============================================
        // 4. 执行升级
        // ============================================
        console.log("⚡ 执行升级...");
        console.log("  (这可能需要几分钟,请耐心等待)\n");

        const upgradedProxy = await upgrades.upgradeProxy(proxyAddress, PredictionMarketV2);
        await upgradedProxy.waitForDeployment();

        const newImplAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);

        console.log("  ✓ 升级完成");
        console.log("  ✓ 新实现合约:", newImplAddress);
        console.log();

        // ============================================
        // 5. 升级后验证
        // ============================================
        console.log("🔍 升级后状态检查...");

        const proxyV2 = await ethers.getContractAt("PredictionMarketV2", proxyAddress);

        const versionAfter = await proxyV2.version();
        const ownerAfter = await proxyV2.owner();
        const nextMarketIdAfter = await proxyV2.nextMarketId();
        const nextOrderIdAfter = await proxyV2.nextOrderId();
        const pausedAfter = await proxyV2.paused();

        console.log("  ✓ 新版本:", versionAfter);
        console.log("  ✓ Owner:", ownerAfter);
        console.log("  ✓ 下一个市场ID:", nextMarketIdAfter.toString());
        console.log("  ✓ 下一个订单ID:", nextOrderIdAfter.toString());
        console.log("  ✓ 暂停状态:", pausedAfter);
        console.log();

        // ============================================
        // 6. 数据完整性验证
        // ============================================
        console.log("✅ 数据完整性验证...");

        let integrityPassed = true;

        if (stateBefore.owner !== ownerAfter) {
            console.error("  ❌ Owner地址改变!");
            integrityPassed = false;
        } else {
            console.log("  ✓ Owner地址不变");
        }

        if (stateBefore.nextMarketId !== nextMarketIdAfter.toString()) {
            console.error("  ❌ 市场ID计数器改变!");
            integrityPassed = false;
        } else {
            console.log("  ✓ 市场ID计数器不变");
        }

        if (stateBefore.nextOrderId !== nextOrderIdAfter.toString()) {
            console.error("  ❌ 订单ID计数器改变!");
            integrityPassed = false;
        } else {
            console.log("  ✓ 订单ID计数器不变");
        }

        if (!integrityPassed) {
            console.error("\n❌ 数据完整性检查失败!");
            console.error("   请立即检查合约状态\n");
            process.exit(1);
        }

        console.log();

        // ============================================
        // 7. 测试V2新增功能
        // ============================================
        console.log("🧪 测试V2新增功能...");

        const [deployer, testUser] = await ethers.getSigners();

        // 测试VIP功能
        console.log("\n  测试1: VIP用户设置");
        const tx1 = await proxyV2.setVipUser(testUser.address, true, 500);
        await tx1.wait();
        console.log("    ✓ VIP用户设置成功");

        const [isVip, discountRate] = await proxyV2.getVipStatus(testUser.address);
        console.log("    ✓ VIP状态:", isVip);
        console.log("    ✓ 折扣率:", discountRate.toString(), "基点 (5%)");

        // 测试市场分类功能
        if (Number(nextMarketIdAfter) > 1) {
            console.log("\n  测试2: 市场分类");
            const tx2 = await proxyV2.setMarketCategory(1, "体育");
            await tx2.wait();
            console.log("    ✓ 市场分类设置成功");

            const category = await proxyV2.getMarketCategory(1);
            console.log("    ✓ 市场1分类:", category);
        } else {
            console.log("\n  测试2: 跳过 (无现有市场)");
        }

        console.log();

        // ============================================
        // 8. 保存升级信息
        // ============================================
        deployment.implementationV2 = newImplAddress;
        deployment.upgradedAt = new Date().toISOString();
        deployment.upgradedVersion = versionAfter;

        fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));

        console.log("💾 升级信息已保存:");
        console.log("  ", deploymentPath);
        console.log();

        // ============================================
        // 9. 完成总结
        // ============================================
        console.log("════════════════════════════════════════════════════════════");
        console.log("✅ 升级成功完成!");
        console.log("════════════════════════════════════════════════════════════");
        console.log();
        console.log("📊 升级摘要:");
        console.log("  版本:", stateBefore.version, "→", versionAfter);
        console.log("  代理地址保持不变:", proxyAddress);
        console.log("  历史数据完整保留: ✓");
        console.log("  V2新功能已启用: ✓");
        console.log();
        console.log("🎉 新增功能:");
        console.log("  1. VIP用户系统 - 享受平台费折扣");
        console.log("  2. 市场分类管理 - 更好的市场组织");
        console.log("  3. 赔率历史追踪 - 数据分析支持");
        console.log();
        console.log("📋 下一步操作:");
        console.log("  1. 更新前端以支持V2新功能");
        console.log("  2. 测试VIP用户投注功能");
        console.log("  3. 验证市场分类显示");
        console.log();

    } catch (error) {
        console.error("\n❌ 升级过程中出错:");
        console.error(error);
        process.exit(1);
    }
}

// 执行升级
main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("\n❌ 升级失败:");
        console.error(error);
        process.exit(1);
    });
