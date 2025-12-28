# Odds Validation Test Script
$BaseUrl = "http://localhost:8080"
$Headers = @{"Content-Type" = "application/json" }

Write-Host "`n=== Step 1: Query Active Markets ===" -ForegroundColor Yellow
$markets = Invoke-RestMethod -Uri "$BaseUrl/api/v1/markets?status=active&limit=5"
$testMarket = $markets.data[0]
$marketId = $testMarket.id
$matchId = $testMarket.market_id
Write-Host "Market ID: $marketId, Match ID: $matchId" -ForegroundColor Green

Write-Host "`n=== Step 2: Push Odds Data ===" -ForegroundColor Yellow
$oddsPayload = @{
    market_id = $matchId.ToString()
    ts        = [int64]((Get-Date).ToUniversalTime() - (Get-Date "1970-01-01")).TotalSeconds
    home      = 1.85
    away      = 1.95
} | ConvertTo-Json

Invoke-RestMethod -Uri "$BaseUrl/api/v1/odds" -Method Post -Headers $Headers -Body $oddsPayload
Write-Host "Odds pushed successfully" -ForegroundColor Green
Start-Sleep -Seconds 1

Write-Host "`n=== Test 1: Valid Market Order ===" -ForegroundColor Cyan
$order1 = @{
    order_id   = Get-Random -Min 10000 -Max 99999
    user_id    = 1
    market_id  = $marketId
    amount     = 100
    odds       = 1.85
    odds_ts    = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    option     = 0
    signature  = "0x1234567890abcdef"
    order_type = "market"
} | ConvertTo-Json

try {
    $result = Invoke-RestMethod -Uri "$BaseUrl/api/v1/orders" -Method Post -Headers $Headers -Body $order1
    Write-Host "SUCCESS: Order created" -ForegroundColor Green
    Write-Host ($result | ConvertTo-Json)
}
catch {
    Write-Host "FAILED: $($_.ErrorDetails.Message)" -ForegroundColor Red
}

Write-Host "`n=== Test 2: Expired Odds ===" -ForegroundColor Cyan
$order2 = @{
    order_id   = Get-Random -Min 10000 -Max 99999
    user_id    = 1
    market_id  = $marketId
    amount     = 50
    odds       = 1.90
    odds_ts    = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() - 15000
    option     = 1
    signature  = "0xabcdef1234567890"
    order_type = "market"
} | ConvertTo-Json

try {
    $result = Invoke-RestMethod -Uri "$BaseUrl/api/v1/orders" -Method Post -Headers $Headers -Body $order2
    Write-Host "UNEXPECTED: Should have been rejected" -ForegroundColor Red
}
catch {
    if ($_.ErrorDetails.Message -match "TOO_OLD") {
        Write-Host "SUCCESS: Correctly rejected (Odds too old)" -ForegroundColor Green
    }
    Write-Host $_.ErrorDetails.Message -ForegroundColor Yellow
}

Write-Host "`n=== Test 3: Large Slippage ===" -ForegroundColor Cyan
$order3 = @{
    order_id   = Get-Random -Min 10000 -Max 99999
    user_id    = 1
    market_id  = $marketId
    amount     = 75
    odds       = 2.10
    odds_ts    = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    option     = 0
    signature  = "0xfedcba"
    order_type = "market"
} | ConvertTo-Json

try {
    $result = Invoke-RestMethod -Uri "$BaseUrl/api/v1/orders" -Method Post -Headers $Headers -Body $order3
    Write-Host "UNEXPECTED: Should have been rejected" -ForegroundColor Red
}
catch {
    if ($_.ErrorDetails.Message -match "SLIPPAGE") {
        Write-Host "SUCCESS: Correctly rejected (Slippage too high)" -ForegroundColor Green
    }
    Write-Host $_.ErrorDetails.Message -ForegroundColor Yellow
}

Write-Host "`n=== Test Complete ===" -ForegroundColor Cyan
