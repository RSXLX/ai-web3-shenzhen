param(
  [string]$Backend = "http://127.0.0.1:8080",
  [string]$Adapter = "http://127.0.0.1:5005",
  [string]$Email = "admin@kmarket.local",
  [string]$Password = "admin123",
  [int]$ChunkSize = 200,
  [int]$Retries = 2,
  [int]$TimeoutSec = 30
)
$ErrorActionPreference = 'Stop'
function CleanStr([string]$s) { if ($null -eq $s) { return $null } $t = -join ($s.ToCharArray() | Where-Object { -not [char]::IsControl($_) }); return $t.Trim() }
$loginBody = @{ email = $Email; password = $Password } | ConvertTo-Json
$resp = Invoke-RestMethod -Method Post -Uri ("$Backend/api/v1/admin/auth/login") -Body $loginBody -ContentType 'application/json'
$token = $resp.data.token
$headers = @{ Authorization = "Bearer $token" }
$teamsResp = Invoke-RestMethod -Method Get -Uri ("$Adapter/nba/teams/full")
$teams = $teamsResp.items
$teamsJson = $teams | ConvertTo-Json -Depth 6
$teamsImport = Invoke-RestMethod -Method Post -Uri ("$Backend/api/v1/admin/nba/teams/import") -Headers $headers -Body $teamsJson -ContentType 'application/json'
$playersResp = Invoke-RestMethod -Method Get -Uri ("$Adapter/nba/players/full")
$players = $playersResp.items
foreach ($p in $players) {
  $p.full_name = CleanStr($p.full_name)
  $p.first_name = CleanStr($p.first_name)
  $p.last_name = CleanStr($p.last_name)
  $p.position = CleanStr($p.position)
  $p.height = CleanStr($p.height)
  $p.weight = CleanStr($p.weight)
}
$successChunks = 0
$failedChunks = 0
for ($i = 0; $i -lt $players.Count; $i += $ChunkSize) {
  $end = [Math]::Min($i + $ChunkSize - 1, $players.Count - 1)
  $chunk = $players[$i..$end]
  $json = $chunk | ConvertTo-Json -Depth 6
  $ok = $false
  try {
    $resp2 = Invoke-WebRequest -Method Post -Uri ("$Backend/api/v1/admin/nba/players/import") -Headers $headers -Body $json -ContentType 'application/json' -TimeoutSec $TimeoutSec
    if ($resp2.StatusCode -eq 200) { $ok = $true }
  } catch {}
  if (-not $ok) {
    for ($r = 1; $r -le $Retries; $r++) {
      try {
        $resp2 = Invoke-WebRequest -Method Post -Uri ("$Backend/api/v1/admin/nba/players/import") -Headers $headers -Body $json -ContentType 'application/json' -TimeoutSec $TimeoutSec
        if ($resp2.StatusCode -eq 200) { $ok = $true; break }
      } catch {}
    }
  }
  if ($ok) { $successChunks++ } else { $failedChunks++ }
}
$stats = Invoke-RestMethod -Method Get -Uri ("$Backend/api/v1/admin/nba/import/stats") -Headers $headers
$summary = [pscustomobject]@{ TeamsImported = $teamsImport.data.imported; PlayerChunksSucceeded = $successChunks; PlayerChunksFailed = $failedChunks; Stats = $stats.data }
$summary | ConvertTo-Json -Depth 6 | Write-Output