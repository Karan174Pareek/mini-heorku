import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { RotateCcw, ArrowRight, X, AlertTriangle } from 'lucide-react';
import { getShortSha } from '../lib/format';

export default function RollbackDialog({
  open,
  onOpenChange,
  currentRelease,
  targetRelease,
  onConfirm,
  loading = false,
}) {
  if (!targetRelease) return null;

  const fromSha = getShortSha(currentRelease);
  const toSha = getShortSha(targetRelease);
  const fromConfig = currentRelease?.configVersion || 1;
  const toConfig = targetRelease?.configVersion || 1;

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!loading) onOpenChange(next); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65" />
        <Dialog.Content
          aria-describedby="rollback-desc"
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[calc(100%-2rem)] max-w-md bg-surface border border-hairline-strong rounded-md p-5 space-y-4 focus:outline-none"
        >
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-sm font-semibold text-ink flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-sem-error" />
              <span>Confirm Rollback</span>
            </Dialog.Title>
            <Dialog.Close
              disabled={loading}
              aria-label="Close dialog"
              className="p-1 rounded hover:bg-elevated text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          <p id="rollback-desc" className="text-xs text-ink-secondary leading-relaxed">
            This immediately updates the Kubernetes Deployment pod template to the target release image and config secret without running a build.
          </p>

          {/* Exact Diff Table */}
          <div className="bg-inset border border-hairline rounded p-3 space-y-2.5 text-xs font-mono">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted font-sans">Image SHA</span>
              <span className="inline-flex items-center gap-2">
                <span className="text-ink-secondary">{fromSha}</span>
                <ArrowRight className="w-3 h-3 text-ink-muted" />
                <span className="text-ink font-semibold">{toSha}</span>
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted font-sans">Config Version</span>
              <span className="inline-flex items-center gap-2">
                <span className="text-ink-secondary">v{fromConfig}</span>
                <ArrowRight className="w-3 h-3 text-ink-muted" />
                <span className="text-ink font-semibold">v{toConfig}</span>
              </span>
            </div>

            {targetRelease.image && (
              <div className="pt-2 border-t border-hairline text-[11px] text-ink-muted truncate" title={targetRelease.image}>
                Target image: {targetRelease.image}
              </div>
            )}
          </div>

          <div className="p-2.5 rounded bg-sem-error/10 border border-sem-error/35 text-xs text-sem-error flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Current release {fromSha} will be marked superseded once target pods pass readiness checks.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline">
            <button
              type="button"
              disabled={loading}
              onClick={() => onOpenChange(false)}
              className="px-3.5 py-1.5 rounded bg-elevated hover:bg-canvas border border-hairline text-xs text-ink-secondary hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => onConfirm(targetRelease._id)}
              className="px-3.5 py-1.5 rounded bg-sem-error hover:opacity-90 text-accent-fg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Rolling back...' : 'Confirm & Rollback'}</span>
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
