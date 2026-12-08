param([switch]$EndToEnd)
$ErrorActionPreference = 'Stop'
$taskVerifyRoot = Split-Path -Parent $PSScriptRoot

function Invoke-Checked {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command failed with exit code $LASTEXITCODE." }
}

Push-Location $taskVerifyRoot
try {
    Invoke-Checked -Command 'dotnet' -Arguments @('test', 'Atm.sln', '--configuration', 'Release', '--logger', 'console;verbosity=normal')
    Push-Location 'frontend'
    try {
        if (Test-Path -LiteralPath 'package-lock.json') {
            Invoke-Checked -Command 'npm.cmd' -Arguments @('ci')
        } else {
            Invoke-Checked -Command 'npm.cmd' -Arguments @('install')
        }
        Invoke-Checked -Command 'npm.cmd' -Arguments @('run', 'build')
        Invoke-Checked -Command 'npm.cmd' -Arguments @('test')
        if ($EndToEnd) {
            Invoke-Checked -Command 'npx.cmd' -Arguments @('playwright', 'install', 'chromium')
            Invoke-Checked -Command 'npm.cmd' -Arguments @('run', 'test:e2e')
        }
    } finally { Pop-Location }
} finally { Pop-Location }
