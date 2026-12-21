param(
  [string]$OutputDir = (Join-Path $PSScriptRoot "..\..\backups")
)

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot "..\..")

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$outputFile = Join-Path $OutputDir "inventory-$timestamp.sql"

docker compose exec -T db sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers "$MYSQL_DATABASE"' |
  Set-Content -LiteralPath $outputFile -Encoding UTF8

Write-Host "Backup created: $outputFile"
