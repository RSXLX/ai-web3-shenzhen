$ErrorActionPreference = "Stop"

$base = "http://127.0.0.1:8080/api/v1"
$fid  = "1762739865508"
$durationSecs = 25
$tickMs = 1000
$stepMin = 2
$stepMax = 5

function Log($msg) { $ts = Get-Date -Format "HH:mm:ss"; Write-Host "[$ts] $msg" }

function New-JwtHs256 {
  param([string]$email,[string]$secret,[int]$ttlSec=900)
  $h = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('{"alg":"HS256","typ":"JWT"}')).TrimEnd('=')
  $now = [int][double](Get-Date -Date (Get-Date).ToUniversalTime() -UFormat %s)
  $p = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('{"sub":"'+$email+'","iat":'+$now+',"exp":'+($now+$ttlSec)+'}')).TrimEnd('=')
  $mac = [System.Security.Cryptography.HMACSHA256]::new(); $mac.Key=[Text.Encoding]::UTF8.GetBytes($secret)
  $s = [Convert]::ToBase64String($mac.ComputeHash([Text.Encoding]::UTF8.GetBytes($h+'.'+$p))).TrimEnd('=')
  return $h+'.'+$p+'.'+$s
}

try { Log "后端健康检查"; $health = Invoke-RestMethod -Method GET -Uri "$base/health"; $health | ConvertTo-Json -Depth 6 } catch { Log "健康检查失败：$($_.Exception.Message)" }

try {
  Log "生成管理员 Bearer 令牌"; $token = New-JwtHs256 -email "admin@kmarket.local" -secret "dev_admin_secret" -ttlSec 600
  Log "Inspect 查询 market_id=$fid 的所有行"; $inspect = Invoke-RestMethod -Method GET -Uri "$base/admin/markets/inspect?market_id=$fid" -Headers @{ Authorization = "Bearer $token" }
  $inspect | ConvertTo-Json -Depth 6
} catch { Log "Inspect 调用失败：$($_.Exception.Message)" }

try { Log "SSE 订阅 30 秒"; $sse = & curl.exe -N -H "Accept: text/event-stream" "$base/sports/live/stream?fixture_id=$fid" --max-time 30; $sse | Out-String | Select-Object -First 50 } catch { Log "SSE 订阅失败：$($_.Exception.Message)" }

try {
  Log "启动模拟 duration_secs=$durationSecs tick_ms=$tickMs step_min=$stepMin step_max=$stepMax"
  $startBody = @{ fixture_id = $fid; duration_secs= $durationSecs; tick_ms = $tickMs; step_min = $stepMin; step_max = $stepMax } | ConvertTo-Json
  $startResp = Invoke-RestMethod -Method POST -Uri "$base/sports/live/sim/start" -ContentType "application/json" -Body $startBody
  $startResp | ConvertTo-Json -Depth 6
} catch { Log "启动模拟失败：$($_.Exception.Message)" }

$viewLogs = @()
for ($i=0; $i -lt 30; $i++) { try { Start-Sleep -Seconds 1; $v = Invoke-RestMethod -Method GET -Uri "$base/sports/live/view?fixture_id=$fid"; $viewLogs += @{ t = (Get-Date).ToString("HH:mm:ss"); status = $v.status; homeScore = $v.homeScore; awayScore = $v.awayScore; liveOdds = $v.liveOdds } } catch { $viewLogs += @{ t = (Get-Date).ToString("HH:mm:ss"); status = "error"; error = $_.Exception.Message } } }
Log "视图拉取 30 次（前 10 条）"; $viewLogs | Select-Object -First 10 | ConvertTo-Json -Depth 6

try {
  Log "手动写入比分（home+1/away+0）"; $bodyS = @{ fixture_id = $fid; ts = [int][double](Get-Date -UFormat %s); home = 1; away = 0 } | ConvertTo-Json; $respS = Invoke-RestMethod -Method POST -Uri "$base/sports/live/scores" -ContentType "application/json" -Body $bodyS; $respS | ConvertTo-Json -Depth 6
  Log "手动写入赔率（home=1.85/away=2.05）"; $bodyO = @{ fixture_id = $fid; ts = [int][double](Get-Date -UFormat %s); home = 1.85; away = 2.05 } | ConvertTo-Json; $respO = Invoke-RestMethod -Method POST -Uri "$base/sports/live/odds" -ContentType "application/json" -Body $bodyO; $respO | ConvertTo-Json -Depth 6
  Log "手动写入后视图"; $v2 = Invoke-RestMethod -Method GET -Uri "$base/sports/live/view?fixture_id=$fid"; $v2 | ConvertTo-Json -Depth 6
} catch { Log "手动写入或视图失败：$($_.Exception.Message)" }

try { $first = $viewLogs | Select-Object -First 1; $homeOddsFirst = $first.liveOdds.home; $awayOddsFirst = $first.liveOdds.away; $scoreChanged = ($viewLogs | Where-Object { $_.homeScore -ne $first.homeScore -or $_.awayScore -ne $first.awayScore }).Count -gt 0; $oddsChanged = ($viewLogs | Where-Object { $_.liveOdds.home -ne $homeOddsFirst -or $_.liveOdds.away -ne $awayOddsFirst }).Count -gt 0; Log ("变化侦测：scoreChanged={0} oddsChanged={1}" -f $scoreChanged, $oddsChanged) } catch { Log "变化侦测失败：$($_.Exception.Message)" }
