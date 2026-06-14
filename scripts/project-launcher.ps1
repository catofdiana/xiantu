param(
  [ValidateSet('', 'start', 'stop', 'open', 'status')]
  [string]$Action = ''
)

$ErrorActionPreference = 'Stop'

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$PidPath = Join-Path $ProjectRoot '.vite-server.pid'
$UrlPath = Join-Path $ProjectRoot '.vite-server.url'
$ServerScript = Join-Path $PSScriptRoot 'dev-server.ps1'
$LogPath = Join-Path $ProjectRoot 'dev-server.log'
$DefaultPort = 5173

function Get-ProjectUrl {
  if (Test-Path $UrlPath) {
    $saved = (Get-Content $UrlPath -Raw).Trim()
    if ($saved) {
      return $saved
    }
  }
  return "http://127.0.0.1:$DefaultPort/"
}

function Test-PortFree {
  param([int]$Port)

  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $connect = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
    $connected = $connect.AsyncWaitHandle.WaitOne(250, $false)
    if ($connected) {
      $client.EndConnect($connect)
      return $false
    }
    return $true
  } catch {
    return $true
  } finally {
    $client.Close()
  }
}

function Get-AvailablePort {
  for ($port = 5173; $port -le 5180; $port++) {
    if (Test-PortFree -Port $port) {
      return $port
    }
  }
  throw 'Ports 5173-5180 are all in use. Close another local dev server first.'
}

function Get-ServerRootProcess {
  if (-not (Test-Path $PidPath)) {
    return $null
  }

  $serverPid = [int](Get-Content $PidPath -Raw)
  $process = Get-Process -Id $serverPid -ErrorAction SilentlyContinue
  if ($null -eq $process) {
    Remove-Item $PidPath -ErrorAction SilentlyContinue
    Remove-Item $UrlPath -ErrorAction SilentlyContinue
    return $null
  }
  return $process
}

function Stop-ProcessTree {
  param([int]$RootPid)

  $children = Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq $RootPid }
  foreach ($child in $children) {
    Stop-ProcessTree -RootPid $child.ProcessId
  }

  Stop-Process -Id $RootPid -Force -ErrorAction SilentlyContinue
}

function Stop-Project {
  $rootProcess = Get-ServerRootProcess
  if ($null -ne $rootProcess) {
    Stop-ProcessTree -RootPid $rootProcess.Id
  }

  $currentProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $PID"
  $currentParentPid = if ($currentProcess) { [int]$currentProcess.ParentProcessId } else { -1 }
  $escapedRoot = [Regex]::Escape($ProjectRoot.Path)
  Get-CimInstance Win32_Process |
    Where-Object {
      $isNotThisScript = $_.ProcessId -ne $PID -and $_.ProcessId -ne $currentParentPid
      $isProjectCommand = $_.CommandLine -and $_.CommandLine -match $escapedRoot
      $isServerProcess = $_.Name -match 'node|npm|cmd|powershell'
      $isNotThisScript -and $isProjectCommand -and $isServerProcess
    } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

  Remove-Item $PidPath -ErrorAction SilentlyContinue
  Remove-Item $UrlPath -ErrorAction SilentlyContinue
  Write-Host ''
  Write-Host 'Project stopped.' -ForegroundColor Green
}

function Start-Project {
  $rootProcess = Get-ServerRootProcess
  if ($null -ne $rootProcess) {
    Write-Host 'Project is already running. Opening browser...' -ForegroundColor Yellow
    Start-Process (Get-ProjectUrl)
    return
  }

  if (-not (Test-Path (Join-Path $ProjectRoot 'node_modules'))) {
    Write-Host 'Installing dependencies with npm install...' -ForegroundColor Yellow
    Push-Location $ProjectRoot
    try {
      $env:npm_config_cache = Join-Path $ProjectRoot '.npm-cache'
      npm install
    } finally {
      Pop-Location
    }
  }

  if (-not (Test-Path (Join-Path $ProjectRoot 'dist\index.html'))) {
    Write-Host 'Production build not found. Running npm run build...' -ForegroundColor Yellow
    Push-Location $ProjectRoot
    try {
      $env:npm_config_cache = Join-Path $ProjectRoot '.npm-cache'
      npm run build
    } finally {
      Pop-Location
    }
  }

  $port = Get-AvailablePort
  $url = "http://127.0.0.1:$port/"
  $url | Out-File -FilePath $UrlPath -Encoding utf8

  $process = Start-Process powershell.exe `
    -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$ServerScript`"", '-Port', "$port", '-Mode', 'preview') `
    -WorkingDirectory $ProjectRoot `
    -WindowStyle Hidden `
    -PassThru

  $process.Id | Out-File -FilePath $PidPath -Encoding ascii
  Write-Host 'Starting project...' -ForegroundColor Cyan
  Start-Sleep -Seconds 3
  Start-Process $url
  Write-Host "Project started: $url" -ForegroundColor Green
}

function Open-Project {
  Start-Process (Get-ProjectUrl)
}

function Show-Status {
  $rootProcess = Get-ServerRootProcess
  if ($null -ne $rootProcess) {
    Write-Host "Running: $(Get-ProjectUrl)"
  } else {
    Write-Host 'Not running'
  }
}

function Show-Menu {
  Clear-Host
  Write-Host 'Heritage Disease Line Map Workbench' -ForegroundColor Cyan
  Write-Host '==================================='
  Write-Host "Project root: $ProjectRoot"
  Write-Host ''

  $running = $null -ne (Get-ServerRootProcess)
  if ($running) {
    Write-Host "Status: running $(Get-ProjectUrl)" -ForegroundColor Green
  } else {
    Write-Host 'Status: stopped' -ForegroundColor DarkYellow
  }

  Write-Host ''
  Write-Host '1. Start project and open browser'
  Write-Host '2. Stop project'
  Write-Host '3. Open browser only'
  Write-Host '4. View dev server log'
  Write-Host '0. Exit'
  Write-Host ''
}

if ($Action -eq 'start') {
  Start-Project
  exit 0
}
if ($Action -eq 'stop') {
  Stop-Project
  exit 0
}
if ($Action -eq 'open') {
  Open-Project
  exit 0
}
if ($Action -eq 'status') {
  Show-Status
  exit 0
}

do {
  Show-Menu
  $choice = Read-Host 'Choose'

  switch ($choice) {
    '1' { Start-Project; pause }
    '2' { Stop-Project; pause }
    '3' { Open-Project; pause }
    '4' {
      if (Test-Path $LogPath) {
        Get-Content $LogPath -Tail 60
      } else {
        Write-Host 'No dev server log yet.'
      }
      pause
    }
    '0' { break }
    default { Write-Host 'Enter 0-4.' -ForegroundColor Yellow; pause }
  }
} while ($true)
