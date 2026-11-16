param(
    [string]$BackupDir = ""
)
$ErrorActionPreference = "Stop"

if (-not $BackupDir) {
    $timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $BackupDir = Join-Path (Get-Location) "backup\$timestamp"
}

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "      PUSHR CONTROL PLANE BACKUP          " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Target backup directory: $BackupDir"

if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

# 1. Backup MongoDB
$mongoDir = Join-Path $BackupDir "mongo"
Write-Host "`n[1/2] Backing up MongoDB database..." -ForegroundColor Yellow
node infra/scripts/backup-db.js $mongoDir
if ($LASTEXITCODE -ne 0) { throw "MongoDB backup failed with exit code $LASTEXITCODE" }

# 2. Backup Git Repositories from pushr-git pod
Write-Host "`n[2/2] Backing up Git bare repositories from pushr-git pod..." -ForegroundColor Yellow
$gitPod = kubectl get pods -n pushr-system -l app=pushr-git -o jsonpath='{.items[0].metadata.name}' 2>&1
if (-not $gitPod -or $gitPod -match "Error") {
    throw "Could not find pushr-git pod in pushr-system namespace: $gitPod"
}

$remoteArchive = "/tmp/repos_backup_$((Get-Date).Ticks).tar.gz"
$localArchive = Join-Path $BackupDir "repos.tar.gz"

kubectl exec -n pushr-system $gitPod -- sh -c "tar -czf $remoteArchive -C /repos ."
if ($LASTEXITCODE -ne 0) { throw "Failed to archive /repos inside pod $gitPod" }

$tempArchiveName = "tmp_backup_$((Get-Date).Ticks).tar.gz"
kubectl cp "pushr-system/${gitPod}:${remoteArchive}" $tempArchiveName
if (Test-Path $tempArchiveName) {
    Move-Item -Path $tempArchiveName -Destination $localArchive -Force
}
kubectl exec -n pushr-system $gitPod -- rm -f $remoteArchive

if (-not (Test-Path $localArchive)) {
    throw "Failed to copy git repos archive to host: $localArchive"
}

Write-Host "`n[SUCCESS] Backup complete! Artifacts saved to: $BackupDir" -ForegroundColor Green
