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
    try {
        $resp = Invoke-WebRequest @params
        $out = [ordered]@{ StatusCode = $resp.StatusCode; Headers = $resp.Headers; Raw = $resp }
        if ($resp.Content) {
            try { $out.Json = $resp.Content | ConvertFrom-Json -Depth 20 } catch { $out.Json = $null }
        } else { $out.Json = $null }
        return [pscustomobject]$out
    } catch {
        $ex = $_.Exception
        if ($ex.Response) {
            $r = $ex.Response
            $status = [int]$r.StatusCode
            $headers = $r.Headers
            $content = ''
            try { $sr = New-Object System.IO.StreamReader($r.GetResponseStream()); $content = $sr.ReadToEnd(); $sr.Dispose() } catch {}
            $raw = [pscustomobject]@{ StatusCode = $status; Headers = $headers; Content = $content }
            return [pscustomobject]@{ StatusCode = $status; Headers = $headers; Raw = $raw; Json = $null }
        }
        throw
    }
}

function Get-EpochSec { [int][math]::Floor((Get-Date).ToUniversalTime().Subtract([datetime]'1970-01-01Z').TotalSeconds) }

function Fail($msg) { Write-Host "[FAIL] $msg" -ForegroundColor Red; throw $msg }
function Pass($msg) { Write-Host "[OK]   $msg" -ForegroundColor Green }
function Step($msg) { Write-Host "[STEP] $msg" -ForegroundColor Cyan }

$backendJob = $null
$backendDir = Resolve-Path (Join-Path $PSScriptRoot '..')

try {
    Step ("Target: {0}; FixtureId: {1}" -f $Origin, $FixtureId)

    if ($RunRustTests) {
        Step "Run cargo test"
        Push-Location $backendDir
        & cargo test -q
        $code = $LASTEXITCODE
        Pop-Location
        if ($code -ne 0) { Fail ("cargo test failed, exit {0}" -f $code) } else { Pass "cargo test passed" }
    }

    if ($SpawnBackend) {
        Step "Spawn backend"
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
        if (-not $ready) { Fail "Backend not ready in time" } else { Pass "Backend ready" }
    }

    Step "Health check /health"
    $health = Invoke-Http -Method GET -Url ("$Origin/health") -Timeout $TimeoutSec
    if ($health.StatusCode -ne 200) { Fail ("Health HTTP {0}" -f $health.StatusCode) } else { Pass "Health OK" }

    Step "Start sim /api/v1/sports/live/sim/start"
    $simStartBody = @{ fixture_id = $FixtureId; duration_secs = $SimDuration; tick_ms = $TickMs }
    $sim = Invoke-Http -Method POST -Url ("$Origin/api/v1/sports/live/sim/start") -Body $simStartBody -Timeout $TimeoutSec
    $simOk = $false
    if ($sim.StatusCode -eq 200) {
        if ($sim.Json -and $sim.Json.ok) { $simOk = $true }
        elseif ($sim.Raw -and $sim.Raw.Content -and ($sim.Raw.Content -match '"ok"\s*:\s*true')) { $simOk = $true }
    }
    if (-not $simOk) {
        Write-Host ("Sim start debug: HTTP={0} Body={1}" -f $sim.StatusCode, ($sim.Raw.Content)) -ForegroundColor Yellow
        Fail "Start sim failed"
    } else { Pass "Sim started" }

    Step "Warm up"
    Start-Sleep -Seconds 2

    Step "Write odds /api/v1/sports/live/odds"
    $now = Get-EpochSec
    $homeW = 2.11; $awayW = 1.77
    $oddsBody = @{ fixture_id = $FixtureId; ts = $now; home = $homeW; away = $awayW }
    $w = Invoke-Http -Method POST -Url ("$Origin/api/v1/sports/live/odds") -Body $oddsBody -Timeout $TimeoutSec
    $wOk = $false
    if ($w.StatusCode -eq 200) {
        if ($w.Json -and $w.Json.ok) { $wOk = $true }
        elseif ($w.Raw -and $w.Raw.Content -and ($w.Raw.Content -match '"ok"\s*:\s*true')) { $wOk = $true }
    }
    if (-not $wOk) {
        Write-Host ("Write odds debug: HTTP={0} Body={1}" -f $w.StatusCode, ($w.Raw.Content)) -ForegroundColor Yellow
        Fail "Write odds failed"
    } else { Pass ("Odds written {0}/{1}" -f $homeW, $awayW) }

    Step "Check latest tick /api/v1/odds_ticks/latest"
    Start-Sleep -Milliseconds 400
    $latest = Invoke-Http -Method GET -Url ("$Origin/api/v1/odds_ticks/latest?match_id=$FixtureId") -Timeout $TimeoutSec
    if ($latest.StatusCode -ne 200) { Fail "Read latest tick failed" }
    Pass "Latest tick OK"

    Step "Check history /api/v1/odds_ticks/history"
    $histUrl = ("{0}/api/v1/odds_ticks/history?match_id={1}`&limit=5" -f $Origin, $FixtureId)
    $hist = Invoke-Http -Method GET -Url $histUrl -Timeout $TimeoutSec
    if ($hist.StatusCode -ne 200) { Fail "History tick invalid" }
    $hc = if ($hist.Raw) { $hist.Raw.Content } else { '' }
    if (-not $hc -or ($hc -notmatch '"series"\s*:\s*\[')) { Fail "History tick invalid" } else { Pass "History present" }

    

    Step "Stop sim /api/v1/sports/live/sim/stop"
    $stop = Invoke-Http -Method POST -Url ("$Origin/api/v1/sports/live/sim/stop") -Body @{ fixture_id = $FixtureId } -Timeout $TimeoutSec
    $stopOk = $false
    if ($stop.StatusCode -eq 200) {
        if ($stop.Json -and $stop.Json.ok) { $stopOk = $true }
        elseif ($stop.Raw -and $stop.Raw.Content -and ($stop.Raw.Content -match '"ok"\s*:\s*true')) { $stopOk = $true }
    }
    if (-not $stopOk) { Fail "Stop sim failed" } else { Pass "Sim stopped" }

    Write-Host "\nAll checks passed" -ForegroundColor Green
    exit 0
}
catch {
    Write-Host ("Error: {0}" -f $_.Exception.Message) -ForegroundColor Red
    exit 1
}
finally {
    if ($backendJob) {
        try { Stop-Job $backendJob -Force | Out-Null } catch {}
        try { Remove-Job $backendJob -Force | Out-Null } catch {}
    }
}