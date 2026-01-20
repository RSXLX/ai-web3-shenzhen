# 赔率校验与订单类型测试脚本

## 环境配置
$BaseUrl = "http://127.0.0.1:8080"
$Headers = @{
    "Content-Type" = "application/json"
}

## 测试场景

### 场景 1: 市价单 - 赔率校验成功
Write-Host "`n=== 场景 1: 市价单赔率校验成功 ===" -ForegroundColor Green

$now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()

$orderPayload = @{
    order_id = 9001
    user_id = 1
    market_id = 1
    amount = 100.0
    odds = 1.85
    odds_ts = $now  # 当前时间戳
    option = 0
    signature = "0x1234567890abcdef"
    order_type = "market"
} | ConvertTo-Json

Write-Host "发送请求: POST $BaseUrl/api/v1/orders"
try {
    $response = Invoke-RestMethod -Uri "$BaseUrl/api/v1/orders" -Method Post -Headers $Headers -Body $orderPayload
    Write-Host "✓ 成功: $($response | ConvertTo-Json)" -ForegroundColor Green
} catch {
    Write-Host "✗ 失败: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "响应: $($_.ErrorDetails.Message)" -ForegroundColor Yellow
}

### 场景 2: 市价单 - 赔率过期
Write-Host "`n=== 场景 2: 市价单赔率过期 ===" -ForegroundColor Cyan

$oldTimestamp = $now - 15000  # 15秒前

$expiredOrderPayload = @{
    order_id = 9002
    user_id = 1
    market_id = 1
    amount = 50.0
    odds = 1.90
    odds_ts = $oldTimestamp  # 过期时间戳
    option = 1
    signature = "0xabcdef1234567890"
    order_type = "market"
} | ConvertTo-Json

Write-Host "发送请求: POST $BaseUrl/api/v1/orders (odds_ts = 15秒前)"
try {
    $response = Invoke-RestMethod -Uri "$BaseUrl/api/v1/orders" -Method Post -Headers $Headers -Body $expiredOrderPayload
    Write-Host "✗ 期望失败但成功了: $($response | ConvertTo-Json)" -ForegroundColor Red
} catch {
    Write-Host "✓ 预期失败: $($_.Exception.Message)" -ForegroundColor Green
    if ($_.ErrorDetails.Message -match "ODDS_VALIDATION_FAILED") {
        Write-Host "✓ 错误码正确: ODDS_VALIDATION_FAILED" -ForegroundColor Green
    }
}

### 场景 3: 限价单创建
Write-Host "`n=== 场景 3: 限价单创建 ===" -ForegroundColor Magenta

$limitOrderPayload = @{
    order_id = 9003
    user_id = 1
    market_id = 1
    amount = 200.0
    odds = 1.80
    odds_ts = $now
    option = 0
    signature = "0xfedcba0987654321"
    order_type = "limit"
    limit_odds = 1.75  # 期望在赔率降到1.75时成交
} | ConvertTo-Json

Write-Host "发送请求: POST $BaseUrl/api/v1/orders (limit order, target=1.75)"
try {
    $response = Invoke-RestMethod -Uri "$BaseUrl/api/v1/orders" -Method Post -Headers $Headers -Body $limitOrderPayload
    Write-Host "✓ 成功: $($response | ConvertTo-Json)" -ForegroundColor Green
} catch {
    Write-Host "✗ 失败: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "响应: $($_.ErrorDetails.Message)" -ForegroundColor Yellow
}

### 场景 4: 查询最新赔率
Write-Host "`n=== 场景 4: 查询最新赔率 ===" -ForegroundColor Yellow

try {
    $latestOdds = Invoke-RestMethod -Uri "$BaseUrl/api/v1/odds_ticks/latest?match_id=1"
    Write-Host "最新赔率:" -ForegroundColor Green
    Write-Host ($latestOdds | ConvertTo-Json -Depth 3)
} catch {
    Write-Host "查询失败: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "`n=== 测试完成 ===" -ForegroundColor Cyan
