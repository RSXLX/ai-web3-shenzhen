param(
  [string]$ApiBase = "http://127.0.0.1:8080/api/v1",
  [string]$AdminEmail = "admin@kmarket.local",
  [string]$AdminPassword = "admin123",
  [string]$Wallet = "0x53C1844Af058fE3B3195e49fEC8f97E0a4F87772",
  [int]$HomeScore = 110,
  [int]$AwayScore = 95
)
$ErrorActionPreference = 'Stop'
$ts = [DateTime]::UtcNow.ToString('yyyy-MM-dd HH:mm:ssZ')
Write-Host "[${ts}] STEP 1: Admin login"
$loginBody = @{ email = $AdminEmail; password = $AdminPassword } | ConvertTo-Json
$loginResp = Invoke-RestMethod -Method Post -Uri "$ApiBase/admin/auth/login" -ContentType 'application/json' -Body $loginBody
$token = $loginResp.data.token
$headers = @{ Authorization = "Bearer $token" }
Write-Host "[${ts}] STEP 1 DONE: token acquired"
$startTime = [DateTime]::UtcNow.AddMinutes(30).ToString('o')
$title = "E2E " + [DateTime]::UtcNow.ToString('yyyyMMddHHmmss')
Write-Host "[${ts}] STEP 2: Create NBA market title=$title"
$createBodyObj = @{ title = $title; option_a = 'Home'; option_b = 'Away'; start_time = $startTime; status = 'pending'; league = 'NBA'; home_name = 'Home'; away_name = 'Away'; onchain = $false }
$createBody = $createBodyObj | ConvertTo-Json -Depth 6
$createResp = Invoke-RestMethod -Method Post -Uri "$ApiBase/admin/markets/create-nba" -Headers $headers -ContentType 'application/json' -Body $createBody
$internalId = $createResp.data.internal_id
$fixtureId = $createResp.data.market_id
Write-Host "[${ts}] STEP 2 DONE: internal_id=$internalId fixture_id=$fixtureId"
$simBody = @{ fixture_id = "$fixtureId" } | ConvertTo-Json
Write-Host "[${ts}] STEP 3: Start live simulation fixture_id=$fixtureId"
$null = Invoke-RestMethod -Method Post -Uri "$ApiBase/sports/live/sim/start" -ContentType 'application/json' -Body $simBody
Write-Host "[${ts}] STEP 3 DONE"
$posBodyObj = @{ wallet_address = $Wallet; fixture_id = [int64]$fixtureId; selected_team = 1; amount = 10.0; multiplier_bps = 185000; odds_home_bps = 185000; odds_away_bps = 200000 }
$posBody = $posBodyObj | ConvertTo-Json -Depth 6
Write-Host "[${ts}] STEP 4: Place order wallet=$Wallet amount=10 odds=18.5 team=HOME"
$posResp = Invoke-RestMethod -Method Post -Uri "$ApiBase/compat/positions" -ContentType 'application/json' -Body $posBody
$orderDbId = $posResp.data.order.id
Write-Host "[${ts}] STEP 4 DONE: order_id=$orderDbId"
$finishBody = @{ market_id = "$fixtureId"; home = $HomeScore; away = $AwayScore } | ConvertTo-Json
Write-Host "[${ts}] STEP 5: Finish match fixture_id=$fixtureId home=$HomeScore away=$AwayScore"
try { $null = Invoke-RestMethod -Method Post -Uri "$ApiBase/sports/live/finish" -ContentType 'application/json' -Body $finishBody; Write-Host "[${ts}] STEP 5 DONE" } catch { Write-Host "[${ts}] STEP 5 WARN: finish API fallback -> manual settle" }
$winOpt = if ($HomeScore -ge $AwayScore) { 0 } else { 1 }
$settleBody = @{ winning_option = $winOpt; resolved_at = [DateTime]::UtcNow.ToString('o') } | ConvertTo-Json
Write-Host "[${ts}] STEP 6: Admin settle market id=$internalId winning_option=$winOpt"
$null = Invoke-RestMethod -Method Post -Uri "$ApiBase/admin/markets/$internalId/settle" -Headers $headers -ContentType 'application/json' -Body $settleBody
Write-Host "[${ts}] STEP 6 DONE"
Write-Host "[${ts}] STEP 7: Admin settle-and-orders id=$internalId"
try { $null = Invoke-RestMethod -Method Post -Uri "$ApiBase/admin/markets/$internalId/settle-and-orders" -Headers $headers -ContentType 'application/json' -Body $settleBody; Write-Host "[${ts}] STEP 7 DONE" } catch { Write-Host "[${ts}] STEP 7 WARN: onchain settle disabled or invalid address" }
$orderResp = Invoke-RestMethod -Method Get -Uri "$ApiBase/orders/$orderDbId"
$claimBody = @{ wallet_address = $Wallet } | ConvertTo-Json
Write-Host "[${ts}] STEP 8: Onchain claim order_id=$orderDbId wallet=$Wallet"
try { $claimResp = Invoke-RestMethod -Method Post -Uri "$ApiBase/orders/$orderDbId/claim" -ContentType 'application/json' -Body $claimBody; $txh = $claimResp.data.txHash; if ($txh) { Write-Host "[${ts}] STEP 8 DONE: txHash=$txh" } else { Write-Host "[${ts}] STEP 8 DONE" } } catch { $claimResp = $null; Write-Host "[${ts}] STEP 8 WARN: onchain claim failed, will do compat claim" }
$compatClaimBody = @{ order_id = $orderDbId; wallet_address = $Wallet; payout = 0 } | ConvertTo-Json
Write-Host "[${ts}] STEP 9: Compat claim order_id=$orderDbId"
$compatClaimResp = Invoke-RestMethod -Method Post -Uri "$ApiBase/compat/positions/claim" -ContentType 'application/json' -Body $compatClaimBody
Write-Host "[${ts}] STEP 9 DONE"
Write-Host "[${ts}] STEP 10: Fetch positions by wallet"
$posList = Invoke-RestMethod -Method Get -Uri "$ApiBase/compat/positions/by-wallet?wallet_address=$Wallet&limit=5"
$posCount = ($posList.data.positions | Measure-Object).Count
Write-Host "[${ts}] STEP 10 DONE: positions=$posCount"
$summary = @{ internal_id = $internalId; fixture_id = $fixtureId; order_id = $orderDbId; order = $orderResp.data; onchain_claim = if ($claimResp -ne $null) { $claimResp.data } else { $null }; compat_claim = $compatClaimResp.data; positions = $posList.data } | ConvertTo-Json -Depth 8
Write-Output $summary
