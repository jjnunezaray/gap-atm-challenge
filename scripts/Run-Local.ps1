param([Parameter(Mandatory = $true)][ValidateSet('Api', 'Web')][string]$Component)
$ErrorActionPreference = 'Stop'
$taskRunRoot = Split-Path -Parent $PSScriptRoot

if ($Component -eq 'Api') {
    & dotnet run --project (Join-Path $taskRunRoot 'backend/Atm.Api') --no-launch-profile --urls 'http://127.0.0.1:5080'
} else {
    Push-Location (Join-Path $taskRunRoot 'frontend')
    try { & npm.cmd run dev } finally { Pop-Location }
}

if ($LASTEXITCODE -ne 0) { throw "$Component exited with code $LASTEXITCODE." }
