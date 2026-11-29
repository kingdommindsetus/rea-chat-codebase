# One-click start for REA Chat inside Astra: makes sure Ollama is up, builds the app the first
# time, starts it on 127.0.0.1:4230 in the background, then opens it in its own app window.
$ErrorActionPreference = 'Continue'
$app    = Split-Path -Parent $MyInvocation.MyCommand.Path
$astra  = Resolve-Path (Join-Path $app '..\..') -ErrorAction SilentlyContinue
$logs   = Join-Path $app 'logs'
$port   = 4230
$url    = "http://127.0.0.1:$port"
New-Item -ItemType Directory -Force $logs | Out-Null

function Test-Port($p) {
    $c = New-Object Net.Sockets.TcpClient
    try { $c.Connect('127.0.0.1', $p); $true } catch { $false } finally { $c.Close() }
}
function Wait-Until([scriptblock]$cond, [int]$seconds) {
    for ($i = 0; $i -lt $seconds; $i++) { if (& $cond) { return $true }; Start-Sleep 1 }
    return $false
}
function Open-Window {
    $chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
                "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
                "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
    $edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
              "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
    $browser = if ($chrome) { $chrome } else { $edge }
    if ($browser) { Start-Process -FilePath $browser -ArgumentList "--app=$url", '--¶»§q«^