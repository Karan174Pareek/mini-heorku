#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./backup/$(date +%Y%m%d-%H%M%S)}"
mkdir -p "$BACKUP_DIR"

echo "=========================================="
echo "      PUSHR CONTROL PLANE BACKUP          "
echo "=========================================="
echo "Target backup directory: $BACKUP_DIR"

# 1. MongoDB backup
echo "[1/2] Backing up MongoDB database..."
node infra/scripts/backup-db.js "$BACKUP_DIR/mongo"

# 2. Git repositories backup
echo "[2/2] Backing up Git bare repositories from pushr-git pod..."
GIT_POD=$(kubectl get pods -n pushr-system -l app=pushr-git -o jsonpath='{.items[0].metadata.name}')
REMOTE_ARCHIVE="/tmp/repos_backup_$$.tar.gz"

kubectl exec -n pushr-system "$GIT_POD" -- sh -c "tar -czf $REMOTE_ARCHIVE -C /repos ."
kubectl cp "pushr-system/${GIT_POD}:${REMOTE_ARCHIVE}" "$BACKUP_DIR/repos.tar.gz"
kubectl exec -n pushr-system "$GIT_POD" -- rm -f "$REMOTE_ARCHIVE"

echo "[SUCCESS] Backup complete! Artifacts saved to: $BACKUP_DIR"
