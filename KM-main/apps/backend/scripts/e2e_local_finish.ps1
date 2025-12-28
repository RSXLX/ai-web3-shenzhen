$ErrorActionPreference = "Stop"
$DatabaseUrl = "postgresql://postgres:55258864@localhost:5432/kmarket"
$ServerAddr = "127.0.0.1:8080"

$env:DATABASE_URL = $DatabaseUrl
$env:SERVER_ADDR = $ServerAddr
$env:ONCHAIN_ETH_ENABLED = "false"
$env:ADMIN_JWT_EMAIL = "admin@kmarket.local"
$env:ADMIN_JWT_SECRET = "dev_admin_secret"

Write-Host "Starting server at http://$ServerAddr"
Start-Process -NoNewWindow -FilePath "cargo" -ArgumentList "run" -WorkingDirectory "$PSScriptRoot\.." | Out-Null
Start-Sleep -Seconds 5

# Admin login
$loginBody = @{ email = "admin@kmarket.local"; password = "admin123" } | ConvertTo-Json
$login = Invoke-RestMethod -Method Post -Uri "http://$ServerAddr/api/v1/admin/auth/login" -ContentType "application/json" -Body $loginBody
$token = $login.data.token
Write-Host "Admin token acquired"

# Create market
$now = Get-Date
$end = $now.AddHours(1)
$marketId = 800100
$startIso = ($now.ToUniversalTime().ToString("s") + "Z")
$endIso = ($end.ToUniversalTime().ToString("s") + "Z")
$mkBody = @{ market_id = $marketId; title = "Fixture $marketId"; description = $null; option_a = "Home"; option_b = "Away"; start_time = $startIso; end_time = $endIso; status = "active" } | ConvertTo-Json
$internalId = $null
try {
  $mk = Invoke-RestMethod -Method Post -Uri "http://$ServerAddr/api/v1/admin/markets" -Headers @{ authorization = "Bearer $token" } -ContentType "application/json" -Body $mkBody
  $internalId = $mk.data.id
} catch {
  $mraw2 = Invoke-RestMethod -Method Get -Uri "http://$ServerAddr/api/v1/markets/raw/by-market-id?market_id=$marketId&latest=true"
  if ($mraw2.data.Count -gt 0) { $internalId = $mraw2.data[0].id }
}
Write-Host "Market created: internalId=$internalId"

# Create user
$userBody = @{ address = "user_e2e_1"; username = $null; email = $null } | ConvertTo-Json
try {
  $user = Invoke-RestMethod -Method Post -Uri "http://$ServerAddr/api/v1/users" -ContentType "application/json" -Body $userBody
  $userId = $user.data.id
} catch {
  $uprofile = Invoke-RestMethod -Method Get -Uri "http://$ServerAddr/api/v1/users/user_e2e_1/profile"
  $userId = $uprofile.data.id
}
Write-Host "User created: id=$userId"

# Create two orders (one win=Away option=1, one lose=Home option=0)
$oid1 = [int64](Get-Date).ToFileTimeUtc()
$oid2 = $oid1 + 1
$ord1 = @{ order_id = $oid1; user_id = $userId; market_id = $internalId; amount = 10.0; odds = 2.0; option = 1 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://$ServerAddr/api/v1/orders" -ContentType "application/json" -Body $ord1 | Out-Null
$ord2 = @{ order_id = $oid2; user_id = $userId; market_id = $internalId; amount = 10.0; odds = 2.0; option = 0 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://$ServerAddr/api/v1/orders" -ContentType "application/json" -Body $ord2 | Out-Null
Write-Host "Orders created"

# Settle via compat endpoint (Away wins)
$resolvedIso = (Get-Date).ToUniversalTime().ToString("s") + "Z"
$compatBody = @{ fixture_id = $marketId; result = 1; resolved_at = $resolvedIso } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://$ServerAddr/api/v1/compat/markets/resolve" -ContentType "application/json" -Body $compatBody | Out-Null

# Verify market is settled
$mraw = Invoke-RestMethod -Method Get -Uri "http://$ServerAddr/api/v1/markets/raw/by-market-id?market_id=$marketId&latest=true"
$status = $mraw.data[0].status
$winning = $mraw.data[0].winning_option
Write-Host "Market status=$status winning_option=$winning"
if ($status -ne "settled" -or $winning -ne 1) { throw "Market verification failed" }

# Verify positions for user
$pos = Invoke-RestMethod -Method Get -Uri "http://$ServerAddr/api/v1/compat/users/user_e2e_1/positions?status=closed&fixture_id=$internalId&limit=10"
$positions = $pos.data.positions
Write-Host "Positions response: $($pos | ConvertTo-Json -Depth 6)"
if ($positions.Count -lt 2) { throw "Positions count verification failed" }
Write-Host "Positions closed=$($positions.Count)"

Write-Host "E2E local finish test PASSED"