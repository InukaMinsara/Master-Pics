$ErrorActionPreference = "Stop"

$checks = @(
    @{ Name = "Node.js"; Cmd = "node"; Args = @("--version") },
    @{ Name = "npm"; Cmd = "npm"; Args = @("--version") },
    @{ Name = "Rust"; Cmd = "rustc"; Args = @("--version") },
    @{ Name = "Cargo"; Cmd = "cargo"; Args = @("--version") },
    @{ Name = "Python 3"; Cmd = "py"; Args = @("-3", "--version") }
)

$missing = @()

foreach ($check in $checks) {
    $command = Get-Command $check.Cmd -ErrorAction SilentlyContinue

    if (-not $command) {
        Write-Host ("MISSING: " + $check.Name) -ForegroundColor Yellow
        $missing += $check.Name
    }
    else {
        $version = & $check.Cmd @($check.Args) 2>&1
        Write-Host ("OK: " + $check.Name + " - " + $version) -ForegroundColor Green
    }
}

if ($missing.Count -gt 0) {
    Write-Host ""
    Write-Host "Install the missing prerequisites:" -ForegroundColor Yellow
    Write-Host "- Node.js LTS and npm"
    Write-Host "- Rust stable via rustup"
    Write-Host "- Python 3.11 or newer"
    Write-Host "- Microsoft C++ Build Tools"
    Write-Host "- Microsoft Edge WebView2 Runtime"
    exit 1
}

Write-Host ""
Write-Host "Prerequisite check complete. Run .\scripts\dev.ps1 from the repository root." -ForegroundColor Green
