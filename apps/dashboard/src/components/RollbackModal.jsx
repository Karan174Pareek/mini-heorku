import React from 'react';
import { RotateCcw, AlertTriangle, X, Check, GitCommit, Settings2, Sparkles } from 'lucide-react';

export default function RollbackModal({ isOpen, releaseId, releaseDetails, onClose, onConfirm, loading }) {
  if (!isOpen) return null;

  const commitSha = releaseDetails?.shortSha || releaseDetails?.commitSha?.substring(0, 7) || releaseId?.substring(0, 8);
  const configVer = releaseDetails?.configVersion || 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative overflow-hidden">
        {/* Amber top line */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-brand-500 to-amber-500"></div>

        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <RotateCcw className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-white tracking-tight">Confirm Rollback</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-300 mb-4 leading-relaxed">
          Are you sure you want to rollback to release <code className="font-mono text-brand-300 font-bold bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">{releaseId}</code>?
        </p>

        {/* Release Metadata Card */}
        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 mb-5 space-y-2 text-xs font-mono">
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5 text-slate-500 font-sans">
              <GitCommit className="w-3.5 h-3.5" />
              Target Commit:
            </span>
            <span className="font-bold text-slate-200">{commitSha}</span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5 text-slate-500 font-sans">
              <Settings2 className="w-3.5 h-3.5" />
              Config Version:
            </span>
            <span className="font-bold text-brand-300">v{configVer}</span>
          </div>
        </div>

        <div className="p-3 bg-amber-950/40 border border-amber-800/60 rounded-xl mb-6 text-xs text-amber-300/90 flex items-start gap-2.5 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            This will redeploy the stored Docker image and restore the matching environment configuration with zero rebuild.
          </span>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800/80">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(releaseId)}
            disabled={loading}
            className="px-5 py-2 bg-gradient-to-r from-amber-600 via-brand-600 to-amber-600 hover:from-amber-500 hover:to-brand-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-brand-500/25 transition-all flex items-center gap-1.5 disabled:opacity-50"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Confirm & Rollback</span>
          </button>
        </div>
      </div>
    </div>
  );
}
