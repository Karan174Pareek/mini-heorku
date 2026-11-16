param(
    [Parameter(Mandatory=$true)]
    [string]$BackupDir
)
$ErrorActionPreference = "Stop"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "      PUSHR CONTROL PLANE RESTORE         " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Restoring from: $BackupDir"

if (-not (Test-Path $BackupDir)) {
    throw "Backup directory '$BackupDir' does not exist."
}

# 1. Restore MongoDB
$mongoDir = Join-Path $BackupDir "mongo"
if (Test-Path $mongoDir) {
    Write-Host "`n[1/2] Restoring MongoDB database..." -ForegroundColor Yellow
    node infra/scripts/restore-db.js $mongoDir
    if ($LASTEXITCODE -ne 0) { throw "MongoDB restore failed with exit code $LASTEXITCODE" }
} else {
    Write-Host "`n[1/2] No mongo/ directory found in backup, skipping DB restore." -ForegroundColor Yellow
}

# 2. Restore Git Repositories
$localArchive = Join-Path $BackupDir "repos.tar.gz"
if (Test-Path $localArchive) {
    Write-Host "`n[2/2] Restoring Git bare repositories to pushr-git pod..." -ForegroundColor Yellow
    $gitPod = kubectl get pods -n pushr-system -l app=pushr-git -o jsonpath='{.items[0].metadata.name}' 2>&1
    if (-not $gitPod -or $gitPod -match "Error") {
        throw "Could not find pushr-git pod in pushr-system namespace: $gitPod"
    }

    $remoteArchive = "/tmp/repos_restore_$((Get-Date).Ticks).tar.gz"
    $tempArchiveName = "tmp_restore_$((Get-Date).Ticks).tar.gz"
    Copy-Item -Path $localArchive -Destination $tempArchiveName -Force
    kubectl cp $tempArchiveName "pushr-system/${gitPod}:${remoteArchive}"
    Remove-Item -Path $tempArchiveName -Force -ErrorAction SilentlyContinue
    kubectl exec -n pushr-system $gitPod -- sh -c "tar -xzf $remoteArchive -C /repos && rm -f $remoteArchive"
    if ($LASTEXITCODE -ne 0) { throw "Failed to extract git repos inside pod $gitPod" }
    Write-Host "[Restore] Git repositories restored successfully." -ForegroundColor Green
} else {
    Write-Host "`n[2/2] No repos.tar.gz found in backup, skipping repos restore." -ForegroundColor Yellow
}

Write-Host "`n[SUCCESS] Restore completed successfully from $BackupDir" -ForegroundColor Green
