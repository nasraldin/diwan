# Run inside a dedicated Windows ARM64 CI guest with an existing Actions runner.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$cache = 'C:\ci-toolcache'
$nodeVersion = '26.13.0'
$goVersion = '1.27.4'
$pnpmVersion = '12.21.0'
$nodeDir = Join-Path $cache "node\$nodeVersion\arm64"
$goDir = Join-Path $cache "go\$goVersion\arm64"
$work = Join-Path $env:TEMP ('ci-tools-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null

function Fetch([string]$Url, [string]$Sha, [string]$Path) {
  Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Path
  if ((Get-FileHash -Algorithm SHA256 $Path).Hash -ne $Sha) {
    throw 'Checksum verification failed'
  }
}

try {
  if (!(Test-Path "$nodeDir.complete")) {
    $zip = Join-Path $work 'node.zip'
    Fetch "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-arm64.zip" 'a9427139595156ef484e1fb08957676e09d4232368dd1743a2a9f93f3d241b14' $zip
    Expand-Archive $zip (Join-Path $work 'node')
    New-Item -ItemType Directory -Path $nodeDir -Force | Out-Null
    Copy-Item (Join-Path $work "node\node-v$nodeVersion-win-arm64\*") $nodeDir -Recurse -Force
    New-Item -ItemType File -Path "$nodeDir.complete" | Out-Null
  }
  if (!(Test-Path "$goDir.complete")) {
    $zip = Join-Path $work 'go.zip'
    Fetch "https://go.dev/dl/go$goVersion.windows-arm64.zip" '9e7a72565792b8ab370b37ac9ac109799237abacb39ff2f541c438b963c0cc64' $zip
    Expand-Archive $zip (Join-Path $work 'go')
    New-Item -ItemType Directory -Path $goDir -Force | Out-Null
    Copy-Item (Join-Path $work 'go\go\*') $goDir -Recurse -Force
    New-Item -ItemType File -Path "$goDir.complete" | Out-Null
  }
  $tools = "$nodeDir;$goDir\bin;C:\ci-tools\node_modules\.bin"
  $env:PATH = "$tools;$env:PATH"
  npm.cmd install --prefix C:\ci-tools "pnpm@$pnpmVersion" --no-audit --no-fund
  if ($LASTEXITCODE) { throw 'Installing pnpm failed' }
  node.exe --version
  go.exe version
  pnpm.cmd --version
} finally {
  Remove-Item -LiteralPath $work -Recurse -Force
}

Set-Content -LiteralPath C:\actions-runner\start-warm.cmd -Encoding Ascii -Value @"
@echo off
set "RUNNER_TOOL_CACHE=$cache"
set "PATH=$tools;%PATH%"
cd /d C:\actions-runner
:listen
call run.cmd
timeout /t 10 /nobreak >nul
goto listen
"@

if ($env:COMPUTERNAME -ne 'CI-WIN-ARM64') {
  Rename-Computer -NewName 'ci-win-arm64' -Force
}
