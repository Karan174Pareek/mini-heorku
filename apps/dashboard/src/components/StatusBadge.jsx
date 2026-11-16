import React from 'react';
import { CheckCircle2, AlertCircle, Loader2, Clock } from 'lucide-react';

export default function StatusBadge({ status }) {
  switch (status) {
    case 'deployed':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-[0_0_12px_rgba(16,185,129,0.15)]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>Deployed</span>
        </span>
      );
    case 'deploying':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 shadow-[0_0_12px_rgba(245,158,11,0.15)]">
          <Loader2 className="w-3 h-3 animate-spin text-amber-400" />
          <span>Deploying</span>
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20 shadow-[0_0_12px_rgba(244,63,94,0.15)]">
          <AlertCircle className="w-3 h-3 text-rose-400" />
          <span>Failed</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-slate-800 text-slate-400 border border-slate-700/60">
          <Clock className="w-3 h-3 text-slate-500" />
          <span>{status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Pending'}</span>
        </span>
      );
  }
}
