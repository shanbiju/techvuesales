# TechVue Sales — PostgreSQL Backup Script
# Requires SUPABASE_DB_URL environment variable (never commit credentials).
param(
  [string]$OutDir = ".\backups"
)

if (-not $env:SUPABASE_DB_URL) {
  Write-Error "Set SUPABASE_DB_URL before running backup."
  exit 1
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$stamp = Get-Date -Format "yyyy-MM-dd_HHmmss"
$outFile = Join-Path $OutDir "techvue_sales_$stamp.dump"

pg_dump --format=custom --no-owner --no-privileges --dbname="$env:SUPABASE_DB_URL" --file="$outFile"
if ($LASTEXITCODE -eq 0) {
  Write-Output "Backup created at $outFile. Encrypt before storing off-site."
} else {
  Write-Error "pg_dump failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}
