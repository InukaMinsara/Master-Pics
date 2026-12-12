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
    if (-not (Get-Command $check.Cmd -ErrorAction SilentlyContinue)) {
        Write-Host ("MISSING: " + $check.Name) -ForegroundColor Yellow
        $missing += $check.Name
    } else {
        $version = & $check.Cmd @($check.Args) 2>&1
        Write-Host ("OK: " + $check.Name + " — " + $version) -ForegroundColor Green
    }
}
if ($missing.Count -gt 0) {
    Write-Host "Install missing prerequisites: Node.js LTS, Rust via rustup, Python 3.11+, Microsoft C++ Build Tools, and WebView2 Runtime." -ForegroundColor Yellow
    exit 1
}
Write-Host "Prerequisites found. Run .\scripts\dev.ps1 from the repository root." -ForegroundColor Green
