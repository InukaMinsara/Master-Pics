$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# Keep the first native Tauri/Rust build within modest RAM and virtual-memory limits.
# Respect explicit values supplied by the user or their environment.
if (-not $env:CARGO_BUILD_JOBS) {
    $env:CARGO_BUILD_JOBS = "1"
}
if (-not $env:CARGO_PROFILE_DEV_DEBUG) {
    $env:CARGO_PROFILE_DEV_DEBUG = "0"
}
Write-Host "Rust build settings: jobs=$env:CARGO_BUILD_JOBS, dev debug info=$env:CARGO_PROFILE_DEV_DEBUG" -ForegroundColor Cyan

if (-not $env:OLLAMA_URL) {
    $env:OLLAMA_URL = "http://127.0.0.1:11434"
}
if (-not $env:OLLAMA_MODEL) {
    $env:OLLAMA_MODEL = "qwen3.5:4b"
}
Write-Host "Local chat model: $env:OLLAMA_MODEL at $env:OLLAMA_URL" -ForegroundColor Cyan

if (-not $env:LOCAL_AI_STUDIO_HOME) {
    if (Test-Path "D:\") {
        $env:LOCAL_AI_STUDIO_HOME = "D:\LocalAIImageStudio"
    } else {
        $env:LOCAL_AI_STUDIO_HOME = Join-Path $env:LOCALAPPDATA "LocalAIImageStudio"
    }
}

$venvPython = Join-Path $root ".venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Cyan
    py -3 -m venv (Join-Path $root ".venv")
}

Write-Host "Installing/verifying local backend dependencies..." -ForegroundColor Cyan
& $venvPython -m pip install -r (Join-Path $root "requirements.txt")

if (-not (Test-Path (Join-Path $root "node_modules"))) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Cyan
    npm install
}

$runtimeDir = Join-Path $root ".runtime"
New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
$backendOut = Join-Path $runtimeDir "backend.log"
$backendErr = Join-Path $runtimeDir "backend-error.log"
$backend = Start-Process -FilePath $venvPython -ArgumentList @(
    "-m", "uvicorn", "backend.app.main:app", "--host", "127.0.0.1", "--port", "8765"
) -WorkingDirectory $root -PassThru -RedirectStandardOutput $backendOut -RedirectStandardError $backendErr

try {
    Write-Host "Local API running at http://127.0.0.1:8765" -ForegroundColor Green
    npm run tauri dev
}
finally {
    if ($backend -and -not $backend.HasExited) {
        Stop-Process -Id $backend.Id -Force -ErrorAction SilentlyContinue
    }
}