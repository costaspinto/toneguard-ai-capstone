$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

try {
    $nodeVersionText = (node --version).Trim()
} catch {
    throw "Node.js 22 or newer is required. Install Node.js, reopen PowerShell, and run this script again."
}

$nodeVersion = [version]($nodeVersionText.TrimStart('v'))
if ($nodeVersion.Major -lt 22) {
    throw "Detected Node.js $nodeVersionText. ToneGuard requires Node.js 22 or newer."
}

if (-not (Test-Path ".env.local")) {
    Copy-Item ".env.example" ".env.local"
    Write-Host "Created .env.local from .env.example. Add your GEMINI_API_KEY before using live AI analysis." -ForegroundColor Yellow
}

if (-not (Test-Path "node_modules")) {
    Write-Host "Installing project dependencies..." -ForegroundColor Cyan
    npm install
    if ($LASTEXITCODE -ne 0) { throw "npm install failed. Check your network connection and npm output." }
}

Write-Host "Starting ToneGuard at http://localhost:3000" -ForegroundColor Green
Write-Host "Stop the development server with Ctrl+C." -ForegroundColor Gray
npm run dev
if ($LASTEXITCODE -ne 0) { throw "The ToneGuard development server exited with an error." }
