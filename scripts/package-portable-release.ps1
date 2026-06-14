param(
  [string]$ReleaseName = ''
)

$ErrorActionPreference = 'Stop'

$Root = Resolve-Path (Join-Path $PSScriptRoot '..')
$Dist = Join-Path $Root 'dist'
if (-not (Test-Path (Join-Path $Dist 'index.html'))) {
  throw 'dist/index.html not found. Run npm run build first.'
}

if (-not $ReleaseName) {
  $ReleaseName = 'heritage-disease-line-map-portable-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
}

$ReleaseRoot = Join-Path $Root 'release'
$ReleaseDir = Join-Path $ReleaseRoot $ReleaseName
$AppDir = Join-Path $ReleaseDir 'app'
$SamplesDir = Join-Path $ReleaseDir 'sample-images'
$DocsDir = Join-Path $ReleaseDir 'docs'

New-Item -ItemType Directory -Force -Path $AppDir, $SamplesDir, $DocsDir | Out-Null
Copy-Item -Path (Join-Path $Dist '*') -Destination $AppDir -Recurse -Force

Get-ChildItem -Path $Root -Filter '*.jpg' -File | ForEach-Object {
  Copy-Item -Path $_.FullName -Destination $SamplesDir -Force
}

foreach ($file in @('README.md', 'docs\QA.md', 'docs\EXPORT_SPEC.md')) {
  $source = Join-Path $Root $file
  if (Test-Path $source) {
    Copy-Item -Path $source -Destination $DocsDir -Force
  }
}

$StartBat = @'
@echo off
title Heritage Disease Line Map
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0portable-server.ps1"
pause
'@

$ServerPs1 = @'
$ErrorActionPreference = "Stop"

$Root = Join-Path $PSScriptRoot "app"
$HostName = "127.0.0.1"

function Test-PortFree {
  param([int]$Port)
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $connect = $client.BeginConnect($HostName, $Port, $null, $null)
    $connected = $connect.AsyncWaitHandle.WaitOne(180, $false)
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
  for ($port = 53173; $port -le 53190; $port++) {
    if (Test-PortFree -Port $port) { return $port }
  }
  throw "No free local port found."
}

function Get-ContentType {
  param([string]$Path)
  switch ([System.IO.Path]::GetExtension($Path).ToLowerInvariant()) {
    ".html" { "text/html; charset=utf-8"; break }
    ".js" { "text/javascript; charset=utf-8"; break }
    ".css" { "text/css; charset=utf-8"; break }
    ".json" { "application/json; charset=utf-8"; break }
    ".png" { "image/png"; break }
    ".jpg" { "image/jpeg"; break }
    ".jpeg" { "image/jpeg"; break }
    ".webp" { "image/webp"; break }
    ".svg" { "image/svg+xml"; break }
    default { "application/octet-stream"; break }
  }
}

function Send-Response {
  param(
    [System.Net.Sockets.NetworkStream]$Stream,
    [int]$Status,
    [string]$StatusText,
    [byte[]]$Body,
    [string]$ContentType
  )
  $header = "HTTP/1.1 $Status $StatusText`r`nContent-Type: $ContentType`r`nContent-Length: $($Body.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n"
  $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
  $Stream.Write($headerBytes, 0, $headerBytes.Length)
  if ($Body.Length -gt 0) {
    $Stream.Write($Body, 0, $Body.Length)
  }
}

$Port = Get-AvailablePort
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Parse($HostName), $Port)
$listener.Start()
$Url = "http://${HostName}:$Port/"

Write-Host ""
Write-Host "Heritage Disease Line Map started:" -ForegroundColor Green
Write-Host $Url -ForegroundColor Cyan
Write-Host ""
Write-Host "Keep this window open while using the app. Close this window to stop it."
Write-Host ""
Start-Process $Url

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $stream = $client.GetStream()
      $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 2048, $true)
      $requestLine = $reader.ReadLine()
      while ($true) {
        $line = $reader.ReadLine()
        if ($null -eq $line -or $line -eq "") { break }
      }

      if (-not $requestLine) {
        $client.Close()
        continue
      }

      $parts = $requestLine.Split(" ")
      $requestPath = if ($parts.Length -ge 2) { $parts[1] } else { "/" }
      $requestPath = $requestPath.Split("?")[0]
      if ($requestPath -eq "/") { $requestPath = "/index.html" }
      $requestPath = [System.Uri]::UnescapeDataString($requestPath)
      $relative = $requestPath.TrimStart("/").Replace("/", [System.IO.Path]::DirectorySeparatorChar)
      $target = [System.IO.Path]::GetFullPath((Join-Path $Root $relative))
      $rootFull = [System.IO.Path]::GetFullPath($Root)

      if (-not $target.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $target -PathType Leaf)) {
        $body = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
        Send-Response -Stream $stream -Status 404 -StatusText "Not Found" -Body $body -ContentType "text/plain; charset=utf-8"
      } else {
        $body = [System.IO.File]::ReadAllBytes($target)
        Send-Response -Stream $stream -Status 200 -StatusText "OK" -Body $body -ContentType (Get-ContentType $target)
      }
    } catch {
      try {
        $body = [System.Text.Encoding]::UTF8.GetBytes("Server Error")
        Send-Response -Stream $stream -Status 500 -StatusText "Server Error" -Body $body -ContentType "text/plain; charset=utf-8"
      } catch {}
    } finally {
      $client.Close()
    }
  }
} finally {
  $listener.Stop()
}
'@

$ReadmeTxt = @(
  'Heritage Disease Line Map - Portable Edition',
  '',
  'How to use:',
  '1. Extract the whole folder.',
  '2. Double-click START.bat.',
  '3. The app will open in your browser automatically.',
  '4. Keep the startup window open while using the app.',
  '5. Close the startup window to stop the app.',
  '',
  'Notes:',
  '- The app runs locally and does not upload photos or project files.',
  '- Do not delete the app folder.',
  '- Sample images are in sample-images.',
  '- Documentation is in docs.',
  '',
  'If it does not open:',
  '- Right-click START.bat and choose Run as administrator.',
  '- Check whether security software blocked PowerShell.'
) -join [Environment]::NewLine

Set-Content -Path (Join-Path $ReleaseDir 'START.bat') -Value $StartBat -Encoding ASCII
Set-Content -Path (Join-Path $ReleaseDir 'portable-server.ps1') -Value $ServerPs1 -Encoding UTF8
Set-Content -Path (Join-Path $ReleaseDir 'README.txt') -Value $ReadmeTxt -Encoding UTF8

$ZipPath = Join-Path $ReleaseRoot ($ReleaseName + '.zip')
if (Test-Path $ZipPath) { Remove-Item $ZipPath -Force }
Compress-Archive -Path (Join-Path $ReleaseDir '*') -DestinationPath $ZipPath -Force

Write-Host $ReleaseDir
Write-Host $ZipPath
