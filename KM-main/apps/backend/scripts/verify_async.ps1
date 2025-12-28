$base = "http://127.0.0.1:8080"
$fixtureId = 999001

Write-Host "--- Starting Async Order Verification ---"

# 1. Place Order (Async)
# We use gateway="x402" to trigger the async path (RelayerTask)
$body = @{
    wallet_address = "0xTestWallet123"
    fixture_id = $fixtureId
    selected_team = 1
    amount = 10
    multiplier_bps = 20000
    gateway = "test_async" # Use non-x402 gateway to bypass 402 challenge but keep signature empty
} | ConvertTo-Json

Write-Host "1. Placing order..."
try {
    $res = Invoke-RestMethod -Method POST -Uri "$base/api/v1/compat/positions" -Body $body -ContentType "application/json"
    if ($res.success -ne $true) { 
        Write-Host "Full Response: " ($res | ConvertTo-Json -Depth 5)
        throw "API Error: $($res.error)" 
    }
    
    $orderId = $res.data.order.id
    $status = $res.data.order.onchain_status
    Write-Host "   Order placed. ID: $orderId, Initial Status: $status"
} catch {
    Write-Error "   Place order failed: $_"
    exit 1
}

# 2. Poll
Write-Host "2. Polling for confirmation..."
for ($i=0; $i -lt 15; $i++) {
    Start-Sleep -Seconds 2
    try {
        $check = Invoke-RestMethod -Method GET -Uri "$base/api/v1/orders/$orderId"
        $newStatus = $check.data.onchain_status
        $sig = $check.data.signature
        Write-Host "   Polling [$i]: Status=$newStatus"
        
        if ($newStatus -eq "CONFIRMED") {
            Write-Host "SUCCESS: Order Confirmed! (Signature: $sig)" -ForegroundColor Green
            exit 0
        }
        if ($newStatus -eq "FAILED") {
            Write-Host "FAILED: Order failed on-chain." -ForegroundColor Red
            exit 1
        }
    } catch {
        Write-Host "   Polling error: $_"
    }
}
Write-Host "TIMEOUT: Order not confirmed in time." -ForegroundColor Yellow
exit 1
