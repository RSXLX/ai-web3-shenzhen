@echo off
REM 临时设置 PostgreSQL 17 优先级
SET PATH=C:\Program Files\PostgreSQL\17\bin;%PATH%

REM 验证版本
echo Checking PostgreSQL version...
psql --version

REM 测试连接
echo.
echo Testing database connection...
psql postgresql://postgres:postgres@localhost:5432/kmarket -c "SELECT version();"

echo.
echo Done! PostgreSQL 17 is now active in this session.
echo.
pause
