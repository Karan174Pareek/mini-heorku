import React from 'react';
import { ExternalLink, ChevronRight, GitCommit, Settings2, Calendar, ShieldCheck, Box } from 'lucide-react';
import StatusBadge from './StatusBadge';

export default function AppCard({ app, onSelect }) {
  const commitSha = app.currentRelease?.shortSha || app.currentRelease?.commitSha?.substring(0, 7) || 'n/a';
  const configVer = app.currentConfigVersion || 1;
  const createdDate = app.createdAt ? new Date(app.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'recently';

  return (
    <div
      onClick={onSelect}
      className="group cursor-pointer glass-panel glass-panel-hover rounded-2xl p-5 flex flex-col justify-between relative overflow-hidden"
    >
      {/* Top accent line on hover */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-brand-500/0 to-transparent group-hover:via-brand-500/80 transition-all duration-300"></div>

      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-slate-300 group-hover:text-brand-300 group-hover:border-brand-500/30 transition-colors">
              <Box className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-white group-hover:text-brand-300 transition-colors tracking-tight font-mono">
              {app.slug}
            </h3>
          </div>
          <StatusBadge status={app.deployStatus} />
        </div>

        {/* Public Ingress Route */}
        <p className="text-xs text-slate-400 font-mono flex items-center gap-1.5 mb-4 truncate text-slate-400/90 group-hover:text-slate-300 transition-colors">
          <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-500" />
          <span>https://{app.slug}.pushr.localhost</span>
        </p>

        {/* Live Config & Commit Info */}
        <div className="grid grid-cols-2 gap-2 text-xs bg-slate-950/70 p-3 rounded-xl border border-slate-800/80 mb-4">
          <div className="flex items-center gap-2">
            <Settings2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <div>
              <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-semibold">Config</span>
              <span className="font-semibold text-slate-200 font-mono">v{configVer}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <GitCommit className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <div>
              <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-semibold">Commit</span>
              <span className="font-semibold text-brand-300 font-mono">{commitSha}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Info */}
      <div className="pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-400">
        <span className="text-[11px] text-slate-500 flex items-center gap-1">
          <Calendar className="w-3 h-3 text-slate-600" />
          {createdDate}
        </span>
        <div className="flex items-center gap-1 text-brand-400 group-hover:text-brand-300 font-medium group-hover:translate-x-1 transition-all">
          <span>Manage</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </div>
  );
}
