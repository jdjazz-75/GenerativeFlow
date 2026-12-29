# Installe ou met a jour GenerativeFlow. Relancable a tout moment : seul ce qui a change est refait.
# Sans accents : Windows PowerShell 5.1 les lit mal dans un script sans marque d'encodage.

$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot 'backend'
$frontend = Join-Path $PSScriptRoot 'frontend'
$python = Join-Path $backend '.venv\Scripts\python.exe'

function Stop-Install([string]$Message) {
    Write-Host ''
    Write-Host "ECHEC : $Message" -ForegroundColor Red
    exit 1
}

function Test-Stamp([string]$Stamp, [string]$Source) {
    if (-not (Test-Path -LiteralPath $Stamp)) { return $false }
    $expected = (Get-FileHash -LiteralPath $Source -Algorithm SHA256).Hash
    return (Get-Content -LiteralPath $Stamp -TotalCount 1) -eq $expected
}

function Write-Stamp([string]$Stamp, [string]$Source) {
    Set-Content -LiteralPath $Stamp -Value (Get-FileHash -LiteralPath $Source -Algorithm SHA256).Hash -Encoding ascii
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Stop-Install 'Node.js est absent. Installez la version LTS depuis https://nodejs.org, puis relancez.'
}
if ([version]((node --version).TrimStart('v')) -lt [version]'22.13') {
    Stop-Install "Node.js $(node --version) est trop ancien. Installez la version LTS depuis https://nodejs.org, puis relancez."
}

if (-not (Test-Path -LiteralPath $python)) {
    Write-Host '1/3  Creation de l''environnement Python...'
    if (-not (Get-Command py -ErrorAction SilentlyContinue)) {
        Stop-Install 'Python est absent. Installez Python 3.13 depuis https://www.python.org, puis relancez.'
    }
    py -3.13 -m venv (Join-Path $backend '.venv')
    if ($LASTEXITCODE -ne 0) {
        Stop-Install 'Python 3.13 est absent. Installez-le depuis https://www.python.org, puis relancez.'
    }
}

$lock = Join-Path $backend 'requirements.lock'
$stamp = Join-Path $backend '.venv\.installed'
if (Test-Stamp $stamp $lock) {
    Write-Host '1/3  Composants Python : a jour'
} else {
    Write-Host '1/3  Installation des composants Python...'
    & $python -m pip install --quiet --disable-pip-version-check -r $lock
    if ($LASTEXITCODE -ne 0) {
        Stop-Install 'les composants Python. Fermez GenerativeFlow, verifiez la connexion internet, puis relancez.'
    }
    Write-Stamp $stamp $lock
}

Set-Location -LiteralPath $frontend
$lock = Join-Path $frontend 'package-lock.json'
$stamp = Join-Path $frontend 'node_modules\.installed'
if (Test-Stamp $stamp $lock) {
    Write-Host '2/3  Composants de l''interface : a jour'
} else {
    Write-Host '2/3  Installation des composants de l''interface...'
    npm.cmd ci --no-fund --no-audit --loglevel=error
    if ($LASTEXITCODE -ne 0) {
        Stop-Install 'les composants de l''interface. Verifiez la connexion internet, puis relancez.'
    }
    Write-Stamp $stamp $lock
}

Write-Host '3/3  Construction de l''interface...'
npm.cmd run build --silent -- --logLevel warn
if ($LASTEXITCODE -ne 0) { Stop-Install 'la construction de l''interface.' }

Write-Host ''
Write-Host 'Installation terminee. Double-cliquez sur start.bat pour lancer GenerativeFlow.' -ForegroundColor Green
