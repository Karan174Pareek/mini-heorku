import React from 'react';
import { Sparkles, Archive, XCircle, Clock } from 'lucide-react';

export default function LifecycleBadge({ lifecycle }) {
  switch (lifecycle) {
    case 'current':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
          <Sparkles className="w-3 h-3 text-emerald-400" />
          <span>Current</span>
        </span>
      );
    case 'superseded':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider rounded-md bg-slate-800/80 text-slate-400 border border-slate-700/50">
          <Archive className="w-3 h-3 text-slate-500" />
          <span>Superseded</span>
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider rounded-md bg-rose-500/15 text-rose-400 border border-rose-500/30">
          <XCircle className="w-3 h-3 text-rose-400" />
          <span>Failed</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] uppercase tracking-wider rounded-md bg-slate-800/60 text-slate-400 border border-slate-700/40">
          <Clock className="w-3 h-3 text-slate-500" />
          <span>{lifecycle || 'Pending'}</span>
        </span>
      );
  }
}
