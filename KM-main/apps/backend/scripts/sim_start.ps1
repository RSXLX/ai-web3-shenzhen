Param(
  [string]$ServerAddr = "127.0.0.1:8080",
  [Parameter(Mandatory=$true)][string]$FixtureId,
  [int]$DurationSec = 60,
  [int]$TickMs = 1000,
  [int]$StepMin = 2,
  [int]$StepMax = 5
)

$base = "http://$ServerAddr"

Write-Host "[1/3] Health check => $base/health" -ForegroundColor Cyan
try {
  $h = Invoke-RestMethod -Method GET -Uri "$base/health" -TimeoutSec 5
  Write-Host (ConvertTo-Json $h -Depth 5)
} catch {
  Write-Host "Backend health request failed: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "[2/3] Start simulation => $base/api/v1/sports/live/sim/start (fixture_id=$FixtureId)" -ForegroundColor Cyan
$body = @{ fixture_id = $FixtureId; duration_secs = $DurationSec; tick_ms = $TickMs; step_min = $StepMin; step_max = $StepMax } | ConvertTo-Json
try {
  $res = Invoke-RestMethod -Method POST -Uri "$base/api/v1/sports/live/sim/start" -ContentType 'application/json' -Body $body -TimeoutSec 10
  Write-Host (ConvertTo-Json $res -Depth 5)
} catch {
  Write-Host "Sim start failed: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "[3/3] View status => $base/api/v1/sports/live/view?fixture_id=$FixtureId" -ForegroundColor Cyan
try {
  $v = Invoke-RestMethod -Method GET -Uri "$base/api/v1/sports/live/view?fixture_id=$FixtureId" -TimeoutSec 5
  Write-Host (ConvertTo-Json $v -Depth 5)
} catch {
  Write-Host "View fetch failed: $($_.Exception.Message)" -ForegroundColor Yellow
}

Write-Host "Done." -ForegroundColor Green