Param(
    [string]$ServerAddr,
    [string]$FixtureId = "999001",
    [int]$TimeoutSec = 30,
    [switch]$RunRustTests,
    [switch]$SpawnBackend,
    [int]$SimDuration = 20,
    [int]$TickMs = 800
)

$ErrorActionPreference = 'Stop'

if (-not $ServerAddr -or [string]::IsNullOrWhiteSpace($ServerAddr)) {
    $ServerAddr = if ($env:SERVER_ADDR) { $env:SERVER_ADDR } else { '127.0.0.1:8080' }
}
$Origin = if ($ServerAddr -match '^https?://') { $ServerAddr } else { "http://$ServerAddr" }

function Invoke-Http {
    Param(
        [ValidateSet('GET','POST','PUT','DELETE','HEAD')][string]$Method,
        [Parameter(Mandatory=$true)][string]$Url,
        [object]$Body = $null,
        [int]$Timeout = 30,
        [hashtable]$Headers = $null
    )
    $params = @{ Method = $Method; Uri = $Url; TimeoutSec = $Timeout; ErrorAction = 'Stop' }
    if ($null -ne $Headers) { $params.Headers = $Headers }
    if ($null -ne $Body) {
        $json = if ($Body -is [string]) { $Body } else { $Body | ConvertTo-Json -Depth 10 }
        $params.ContentType = 'application/json'
        $params.Body = $json
    }
    $resp = Invoke-WebRequest @params
    $out = [ordered]@{ StatusCode = $resp.StatusCode; Headers = $resp.Headers; Raw = $resp }
    if ($resp.Content) {
        try { $out.Json = $resp.Content | ConvertFrom-Json -Depth 20 } catch { $out.Json = $null }
    } else { $out.Json = $null }
    return [pscustomobject]$out
}

function Get-EpochSec { [int][math]::Floor((Get-Date).ToUniversalTime().Subtract([datetime]'1970-01-01Z').TotalSeconds) }

function Fail($msg) { Write-Host "[FAIL] $msg" -ForegroundColor Red; throw $msg }
function Pass($msg) { Write-Host "[OK]   $msg" -ForegroundColor Green }
function Step($msg) { Write-Host "[STEP] $msg" -ForegroundColor Cyan }

$backendJob = $null
$backendDir = Resolve-Path (Join-Path $PSScriptRoot '..')

try {
    Step ("目标服务: {0}；FixtureId: {1}" -f $Origin, $FixtureId)

    if ($RunRustTests) {
        Step "运行 cargo test"
        Push-Location $backendDir
        & cargo test -q
        $code = $LASTEXITCODE
        Pop-Location
        if ($code -ne 0) { Fail "cargo test 失败，退出码 $code" } else { Pass "cargo test 通过" }
    }

    if ($SpawnBackend) {
        Step "后台启动后端服务"
        $backendJob = Start-Job -ScriptBlock {
            Param($dir)
            Push-Location $dir
            $env:RUST_LOG = 'info'
            & cargo run
            Pop-Location
        } -ArgumentList $backendDir
        $deadline = (Get-Date).AddSeconds([Math]::Max($TimeoutSec, 30))
        $ready = $false
        do {
            try {
                $r = Invoke-Http -Method GET -Url ("$Origin/health") -Timeout 3
                if ($r.StatusCode -eq 200 -and $r.Json -and $r.Json.success -eq $true -and $r.Json.data.database -eq 'ok') { $ready = $true; break }
            } catch { Start-Sleep -Milliseconds 300 }
        } while ((Get-Date) -lt $deadline)
        if (-not $ready) { Fail "后端在超时时间内未就绪" } else { Pass "后端就绪" }
    }

    Step "健康检查 /health"
    $health = Invoke-Http -Method GET -Url ("$Origin/health") -Timeout $TimeoutSec
    if ($health.StatusCode -ne 200) { Fail "健康检查 HTTP $($health.StatusCode)" }
    if (-not $health.Json -or -not $health.Json.success -or $health.Json.data.database -ne 'ok') { Fail "健康检查返回异常" } else { Pass "数据库: $($health.Json.data.database) 版本: $($health.Json.data.version)" }

    Step "启动模拟 /api/v1/sports/live/sim/start"
    $simStartBody = @{ fixture_id = $FixtureId; duration_secs = $SimDuration; tick_ms = $TickMs }
    $sim = Invoke-Http -Method POST -Url ("$Origin/api/v1/sports/live/sim/start") -Body $simStartBody -Timeout $TimeoutSec
    if ($sim.StatusCode -ne 200 -or -not $sim.Json -or -not $sim.Json.ok) { Fail "启动模拟失败" } else { Pass "模拟已启动" }

    Step "轮询视图 /api/v1/sports/live/view"
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    $viewOk = $false
    $liveHome = $null; $liveAway = $null; $status = ''
    do {
        $view = Invoke-Http -Method GET -Url ("$Origin/api/v1/sports/live/view?fixture_id=$FixtureId") -Timeout 6
        if ($view.StatusCode -eq 200 -and $view.Json) {
            $status = $view.Json.status
            $liveHome = $view.Json.liveOdds.home
            $liveAway = $view.Json.liveOdds.away
            if ($status -in @('pre','live') -and [double]$liveHome -ge 1.4 -and [double]$liveHome -le 3.6 -and [double]$liveAway -ge 1.4 -and [double]$liveAway -le 3.6) { $viewOk = $true; break }
        }
        Start-Sleep -Milliseconds 400
    } while ((Get-Date) -lt $deadline)
    if (-not $viewOk) { Fail "视图轮询未达预期，status=$status home=$liveHome away=$liveAway" } else { Pass "视图就绪 status=$status liveOdds=[$([math]::Round($liveHome,2)),$([math]::Round($liveAway,2))]" }

    Step "写入一笔自定义赔率 /api/v1/sports/live/odds"
    $now = Get-EpochSec
    $homeW = 2.11; $awayW = 1.77
    $oddsBody = @{ fixture_id = $FixtureId; ts = $now; home = $homeW; away = $awayW }
    $w = Invoke-Http -Method POST -Url ("$Origin/api/v1/sports/live/odds") -Body $oddsBody -Timeout $TimeoutSec
    if ($w.StatusCode -ne 200 -or -not $w.Json -or -not $w.Json.ok) { Fail "写入赔率失败" } else { Pass "赔率已写入 $homeW/$awayW" }

    Step "校验最新 tick /api/v1/odds_ticks/latest"
    Start-Sleep -Milliseconds 400
    $latest = Invoke-Http -Method GET -Url ("$Origin/api/v1/odds_ticks/latest?match_id=$FixtureId") -Timeout $TimeoutSec
    if ($latest.StatusCode -ne 200 -or -not $latest.Json -or -not $latest.Json.ok) { Fail "读取最新 tick 失败" }
    $lh = [double]$latest.Json.home; $la = [double]$latest.Json.away
    $diffOk = ([math]::Abs($lh - $homeW) -le 0.25) -and ([math]::Abs($la - $awayW) -le 0.25)
    if (-not $diffOk) { Fail "最新 tick 与写入偏差过大: got $lh/$la" } else { Pass "最新 tick $lh/$la" }

    Step "校验历史 tick /api/v1/odds_ticks/history"
    $histUrl = ("{0}/api/v1/odds_ticks/history?match_id={1}`&limit=5" -f $Origin, $FixtureId)
    $hist = Invoke-Http -Method GET -Url $histUrl -Timeout $TimeoutSec
    if ($hist.StatusCode -ne 200 -or -not $hist.Json -or -not $hist.Json.ok -or -not $hist.Json.series -or $hist.Json.series.Count -lt 1) { Fail "历史 tick 校验失败" } else { Pass "历史 tick 条数: $($hist.Json.series.Count)" }

    Step "SSE 探活 /api/v1/sports/live/stream"
    $sse = Invoke-Http -Method HEAD -Url ("$Origin/api/v1/sports/live/stream?fixture_id=$FixtureId") -Timeout 5 -Headers @{ Accept = 'text/event-stream' }
    if ($sse.StatusCode -ne 200 -and $sse.StatusCode -ne 204) { Fail "SSE 探活返回 $($sse.StatusCode)" }
    $ct = $sse.Headers['Content-Type']
    if ($ct -and ($ct -notmatch 'text/event-stream')) { Fail "SSE Content-Type 非预期: $ct" } else { Pass "SSE 可用" }

    Step "结束模拟 /api/v1/sports/live/sim/stop"
    $stop = Invoke-Http -Method POST -Url ("$Origin/api/v1/sports/live/sim/stop") -Body @{ fixture_id = $FixtureId } -Timeout $TimeoutSec
    if ($stop.StatusCode -ne 200 -or -not $stop.Json -or -not $stop.Json.ok) { Fail "停止模拟失败" } else { Pass "模拟已停止" }

    Write-Host "\n全部验证通过" -ForegroundColor Green
    exit 0
}
catch {
    Write-Host "错误: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
finally {
    if ($backendJob) {
        try { Stop-Job $backendJob -Force | Out-Null } catch {}
        try { Remove-Job $backendJob -Force | Out-Null } catch {}
    }
}