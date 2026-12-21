param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile
)

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot "..\..")

if (-not (Test-Path -LiteralPath $BackupFile)) {
  throw "Backup file not found: $BackupFile"
}

$confirm = Read-Host "Restore will replace existing database contents. Type RESTORE to continue"
if ($confirm -ne 'RESTORE') {
  throw 'Restore cancelled'
}

Get-Content -LiteralPath $BackupFile -Raw |
  docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"'

Write-Host "Database restore completed"
