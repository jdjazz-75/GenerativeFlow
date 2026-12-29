# Lance GenerativeFlow. Tout le reste est dans backend/app/launcher.
# Sans accents : Windows PowerShell 5.1 les lit mal dans un script sans marque d'encodage.

$python = Join-Path $PSScriptRoot 'backend\.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $python)) {
    Write-Host 'GenerativeFlow n''est pas encore installe.  /  GenerativeFlow is not installed yet.'
    Write-Host "Commande a lancer  /  Command to run :  $(Join-Path $PSScriptRoot 'install.bat')"
    exit 2
}

Set-Location -LiteralPath (Join-Path $PSScriptRoot 'backend')
& $python -m app
exit $LASTEXITCODE
