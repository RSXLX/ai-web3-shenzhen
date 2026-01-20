@echo off
REM NBA 数据同步服务启动脚本 (Windows)

echo ================================================
echo NBA Data Sync Service - Production Startup
echo ================================================
echo.

REM 检查环境变量
if not defined THERUNDOWN_API_KEY (
    echo [ERROR] THERUNDOWN_API_KEY not set!
    echo Please set it in .env file or environment
    pause
    exit /b 1
)

echo [INFO] TheRundown API Key: %THERUNDOWN_API_KEY:~0,10%...
echo [INFO] Service Mode: Production
echo.

REM 切换到脚本目录
cd /d %~dp0

REM 激活虚拟环境 (如果使用)
REM call venv\Scripts\activate.bat

REM 运行监控测试
echo [STEP 1/3] Running system health check...
python production_monitor.py
if errorlevel 1 (
    echo [ERROR] Health check failed!
    pause
    exit /b 1
)
echo.

REM 运行一次性同步测试
echo [STEP 2/3] Testing sync once...
python sync_nba_live.py --dry
if errorlevel 1 (
    echo [ERROR] Sync test failed!
    pause
    exit /b 1
)
echo.

REM 启动持续同步服务
echo [STEP 3/3] Starting continuous sync service...
echo Sync interval: 300 seconds (5 minutes)
echo Press Ctrl+C to stop
echo.

python sync_nba_live.py --loop --interval 300

pause
