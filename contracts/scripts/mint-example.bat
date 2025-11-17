@echo off
chcp 65001 >nul
cls

REM KMARKToken Mint 快速示例脚本 (Windows 版本)

:main_menu
echo ============================================
echo KMARKToken Mint 示例脚本
echo ============================================
echo.

echo 请选择操作:
echo.
echo 1. 查看合约信息
echo 2. 交互式 mint (推荐)
echo 3. 环境变量 mint 示例
echo 4. 批量 mint 示例
echo 5. 常见用例示例
echo 6. 查看重要提示
echo 0. 退出
echo.

set /p choice="请输入选项 (0-6): "

if "%choice%"=="0" goto exit
if "%choice%"=="1" goto show_info
if "%choice%"=="2" goto example_interactive
if "%choice%"=="3" goto example_env
if "%choice%"=="4" goto example_batch
if "%choice%"=="5" goto example_usecases
if "%choice%"=="6" goto important_notes

echo 无效选项
pause
cls
goto main_menu

:show_info
cls
echo ============================================
echo 当前合约信息
echo ============================================
echo.

REM 查找最新的部署文件
for /f "delims=" %%i in ('dir /b /o-d deployments\*.json 2^>nul') do (
    set LATEST_FILE=%%i
    goto found_file
)

echo 未找到部署文件
echo 请先部署合约
echo.
pause
cls
goto main_menu

:found_file
echo 部署文件: %LATEST_FILE%
echo.

REM 使用 node 读取 JSON
node -e "const fs=require('fs');const d=JSON.parse(fs.readFileSync('deployments/%LATEST_FILE%','utf-8'));console.log('网络:',d.network);console.log('Chain ID:',d.chainId);console.log('合约地址:',d.contracts.KMARKToken.address);console.log('部署者:',d.deployer);console.log('代币符号:',d.contracts.KMARKToken.symbol);console.log('初始供应:',d.contracts.KMARKToken.initialSupply,'KMARK');console.log('最大供应:',d.contracts.KMARKToken.maxSupply,'KMARK');"

echo.
echo ============================================
echo.
pause
cls
goto main_menu

:example_interactive
cls
echo ============================================
echo 示例 1: 交互式 mint (推荐)
echo ============================================
echo.
echo 运行后会提示你输入接收地址和数量
echo.
echo 命令:
echo   npm run mint:testnet
echo.
echo 或者:
echo   npx hardhat run scripts/mint.js --network bscTestnet
echo.
echo ============================================
echo.

set /p run="是否立即运行? (Y/N): "
if /i "%run%"=="Y" (
    npm run mint:testnet
)

echo.
pause
cls
goto main_menu

:example_env
cls
echo ============================================
echo 示例 2: 通过环境变量 mint
echo ============================================
echo.
echo 一行命令完成 mint 操作
echo.
echo 命令格式:
echo   set RECIPIENT=接收地址
echo   set AMOUNT=数量
echo   npm run mint:testnet
echo.
echo 示例:
echo   set RECIPIENT=0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610
echo   set AMOUNT=1000
echo   npm run mint:testnet
echo.
echo 说明:
echo   - RECIPIENT: 接收代币的钱包地址
echo   - AMOUNT: mint 数量 (不含精度)
echo   - 1000 表示 1000 KMARK
echo.
echo ============================================
echo.

set /p custom="是否输入自定义参数并运行? (Y/N): "
if /i "%custom%"=="Y" (
    echo.
    set /p RECIPIENT="接收地址: "
    set /p AMOUNT="mint 数量: "
    echo.
    echo 即将执行:
    echo RECIPIENT=%RECIPIENT%
    echo AMOUNT=%AMOUNT%
    echo.
    set /p confirm="确认执行? (Y/N): "
    if /i "!confirm!"=="Y" (
        npm run mint:testnet
    )
)

echo.
pause
cls
goto main_menu

:example_batch
cls
echo ============================================
echo 示例 3: 批量 mint
echo ============================================
echo.
echo 一次性 mint 到多个地址
echo.
echo 步骤:
echo   1. 编辑 scripts\mint.js 文件
echo   2. 找到 BATCH_RECIPIENTS 数组
echo   3. 添加你的地址和数量:
echo.
echo      const BATCH_RECIPIENTS = [
echo        { address: "0x1111...", amount: "1000" },
echo        { address: "0x2222...", amount: "2000" },
echo        { address: "0x3333...", amount: "3000" },
echo      ];
echo.
echo   4. 运行批量 mint:
echo      npm run mint:batch:testnet
echo.
echo ============================================
echo.

set /p edit="是否打开 mint.js 进行编辑? (Y/N): "
if /i "%edit%"=="Y" (
    notepad scripts\mint.js
)

set /p run="是否运行批量 mint? (Y/N): "
if /i "%run%"=="Y" (
    npm run mint:batch:testnet
)

echo.
pause
cls
goto main_menu

:example_usecases
cls
echo ============================================
echo 示例 4: 常见用例
echo ============================================
echo.

echo A. 空投给早期用户 (1000 KMARK)
echo    set RECIPIENT=0x1111...
echo    set AMOUNT=1000
echo    npm run mint:testnet
echo.

echo B. 奖励给社区贡献者 (5000 KMARK)
echo    set RECIPIENT=0x2222...
echo    set AMOUNT=5000
echo    npm run mint:testnet
echo.

echo C. 团队预留 (100000 KMARK)
echo    set RECIPIENT=0x3333...
echo    set AMOUNT=100000
echo    npm run mint:testnet
echo.

echo D. 流动性激励池 (1000000 KMARK)
echo    set RECIPIENT=0x4444...
echo    set AMOUNT=1000000
echo    npm run mint:testnet
echo.

echo ============================================
echo.
pause
cls
goto main_menu

:important_notes
cls
echo ============================================
echo 重要提示
echo ============================================
echo.

echo 1. 权限要求:
echo    - 只有合约 owner 才能执行 mint
echo    - 确保 .env 中配置的是 owner 账户私钥
echo.

echo 2. 供应限制:
echo    - 最大供应: 10,000,000,000 KMARK (100亿)
echo    - 当前供应: 可通过脚本查看
echo    - mint 后不能超过最大供应
echo.

echo 3. 网络选择:
echo    - 测试网: mint:testnet
echo    - 主网: mint:mainnet (谨慎使用)
echo.

echo 4. Gas 费用:
echo    - 确保账户有足够的 BNB 支付 Gas
echo    - 单次 mint 约消耗 ~50,000 Gas
echo.

echo 5. 安全建议:
echo    - 先在测试网测试
echo    - 确认地址和数量无误
echo    - 不要泄露私钥
echo.

echo ============================================
echo.
pause
cls
goto main_menu

:exit
echo 退出程序
exit /b 0
