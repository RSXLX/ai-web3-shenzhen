#!/usr/bin/env pwsh
# 赔率模拟测试脚本
# 使用: .\test_odds_simulation.ps1 [market_id] [duration_secs]

param(
    [string]$MarketId = "9999999",
    [int]$Duration = 60
)

$BaseUrl = "http://localhost:8080/api/v1"

Write-Host "=== 赔率模拟测试 ===" -ForegroundColor Cyan
Write-Host "Market ID: $MarketId"
Write-Host "Duration: $Duration seconds"
Write-Host ""

# 1. 启动模拟
Write-Host ">> 启动模拟..." -ForegroundColor Yellow
$body = @{
    fixture_id = $MarketId
    duration_secs = $Duration
    tick_ms = 1000
} | ConvertTo-Json

try {
    $resp = Invoke-RestMethod -Uri "$BaseUrl/sports/live/sim/start" -Method POST -Body $body -ContentType "application/json"
    Write-Host "   模拟已启动: $($resp | ConvertTo-Json -Compress)" -ForegroundColor Green
} catch {
    Write-Host "   启动失败: $_" -ForegroundColor Red
    exit 1
}

# 2. 监控赔率变化
Write-Host ""
Write-Host ">> 监控赔率变化 (按 Ctrl+C 停止)..." -ForegroundColor Yellow
Write-Host "   打开浏览器查看: http://localhost:5173/sport/$MarketId" -ForegroundColor Cyan
Write-Host ""

$endTime = (Get-Date).AddSeconds($Duration)
while ((Get-Date) -lt $endTime) {
    try {
        $view = Invoke-RestMethod -Uri "$BaseUrl/sports/live/view?market_id=$MarketId" -Method GET
        $homeOdds = [math]::Round($view.liveOdds.home, 2)
        $awayOdds = [math]::Round($view.liveOdds.away, 2)
        $homeScore = $view.homeScore
        $awayScore = $view.awayScore
        $remaining = [math]::Round(($endTime - (Get-Date)).TotalSeconds)
        
        Write-Host "`r   [$remaining s] 赔率: H $homeOdds / A $awayOdds | 比分: $homeScore - $awayScore   " -NoNewline
    } catch {
        Write-Host "`r   获取数据失败...   " -NoNewline
    }
    Start-Sleep -Seconds 1
}

Write-Host ""
Write-Host ""
Write-Host ">> 模拟结束!" -ForegroundColor Green

# 3. 查询最终状态
Write-Host ">> 查询最终状态..." -ForegroundColor Yellow
try {
    $final = Invoke-RestMethod -Uri "$BaseUrl/sports/live/view?market_id=$MarketId" -Method GET
    Write-Host "   最终比分: $($final.homeTeam) $($final.homeScore) - $($final.awayScore) $($final.awayTeam)"
    Write-Host "   市场状态: $($final.status)"
    Write-Host "   赔率: H $($final.liveOdds.home) / A $($final.liveOdds.away)"
} catch {
    Write-Host "   查询失败: $_" -ForegroundColor Red
}

Write-Host ""
Write-Host "=== 测试完成 ===" -ForegroundColor Cyan
Write-Host "现在可以在前端页面进行下单测试: http://localhost:5173/sport/$MarketId"
