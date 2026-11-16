#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-}"
if [ -z "$BACKUP_DIR" ] || [ ! -d "$BACKUP_DIR" ]; then
  echo "Usage: $0 <backup-directory>"
  exit 1
fi

echo "=========================================="
echo "      PUSHR CONTROL PLANE RESTORE         "
echo "=========================================="
echo "Restoring from: $BACKUP_DIR"

# 1. MongoDB restore
if [ -d "$BACKUP_DIR/mongo" ]; then
  echo "[1/2] Restoring MongoDB database..."
  node infra/scripts/restore-db.js "$BACKUP_DIR/mongo"
fi

# 2. Git repositories restore
if [ -f "$BACKUP_DIR/repos.tar.gz" ]; then
  echo "[2/2] Restoring Git bare repositories..."
  GIT_POD=$(kubectl get pods -n pushr-system -l app=pushr-git -o jsonpath='{.items[0].metadata.name}')
  REMOTE_ARCHIVE="/tmp/repos_restore_$$.tar.gz"
  kubectl cp "$BACKUP_DIR/repos.tar.gz" "pushr-system/${GIT_POD}:${REMOTE_ARCHIVE}"
  kubectl exec -n pushr-system "$GIT_POD" -- sh -c "tar -xzf $REMOTE_ARCHIVE -C /repos && rm -f $REMOTE_ARCHIVE"
  echo "[SUCCESS] Git repositories restored."
fi

echo "[SUCCESS] Restore completed successfully."
