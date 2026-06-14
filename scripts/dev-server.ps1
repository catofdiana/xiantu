param(
  [int]$Port = 5173,
  [ValidateSet('dev', 'preview')]
  [string]$Mode = 'preview'
)

$ErrorActionPreference = 'Stop'

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$LogPath = Join-Path $ProjectRoot 'dev-server.log'

Set-Location $ProjectRoot
$env:npm_config_cache = Join-Path $ProjectRoot '.npm-cache'

"[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Starting Vite $Mode server on port $Port..." | Out-File -FilePath $LogPath -Encoding utf8 -Append
if ($Mode -eq 'preview') {
  npm run preview -- --host 127.0.0.1 --port $Port *>> $LogPath
} else {
  npm run dev -- --host 127.0.0.1 --port $Port *>> $LogPath
}
