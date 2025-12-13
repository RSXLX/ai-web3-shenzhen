param(
    [string]$BackendDir = (Join-Path $PSScriptRoot 'KM-main\kmarket-backend'),
    [string]$FrontendDir = (Join-Path $PSScriptRoot 'KM-main\fronted'),
    [string]$PythonDir = (Join-Path $PSScriptRoot 'KM-main\adapters\nba_service'),
    [string]$PythonScript = 'sync_nba_live.py'
)

function Start-Proc($wd, $cmd) {
    Start-Process -FilePath 'powershell' -ArgumentList @('-NoExit','-Command', "cd '$wd'; $cmd") -WorkingDirectory $wd -WindowStyle Normal | Out-Null
}

if (Test-Path $BackendDir) { Start-Proc $BackendDir 'cargo run --bin kmarket-backend' }
if (Test-Path $FrontendDir) { Start-Proc $FrontendDir 'npm run dev' }

$pyScriptPath = Join-Path $PythonDir $PythonScript
if (Test-Path $pyScriptPath) {
    $venvPython = Join-Path $PythonDir '.venv\Scripts\python.exe'
    if (-not (Test-Path $venvPython)) {
        Start-Proc $PythonDir 'python -m venv .venv; .\.venv\Scripts\python.exe -m pip install --upgrade pip'
        Start-Sleep -Seconds 2
    }
    Start-Proc $PythonDir ".\.venv\Scripts\python.exe $PythonScript --loop --adaptive"
}

