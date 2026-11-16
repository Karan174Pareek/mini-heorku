import React from 'react';
import { History, RefreshCw, RotateCcw, GitCommit, Sparkles, Check, Package, Cpu } from 'lucide-react';
import LifecycleBadge from '../LifecycleBadge';

export default function ReleasesTab({ releases, rollingBackId, onTriggerRollback, onRefresh, loading }) {
  return (
    <div className="glass-panel rounded-2xl overflow-hidden shadow-2xl">
      {/* Header */}
      <div className="p-5 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-brand-400">
            <History className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">Release History</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Rollback to any previous successful release with zero downtime and no rebuild required.
            </p>
          </div>
        </div>

        <button
          onClick={onRefresh}
          disabled={loading}
          className="px-3 py-1.5 bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 hover:text-white rounded-xl text-xs font-medium transition-colors flex items-center gap-1.5 border border-slate-700/60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950/70 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold">
            <tr>
              <th className="py-3.5 px-5">Release ID</th>
              <th className="py-3.5 px-4">Commit</th>
              <th className="py-3.5 px-4">Lifecycle</th>
              <th className="py-3.5 px-4">Deploy Status</th>
              <th className="py-3.5 px-4">Config</th>
              <th className="py-3.5 px-4">Strategy</th>
              <th className="py-3.5 px-4">Created</th>
              <th className="py-3.5 px-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-mono text-slate-300">
            {releases.length === 0 ? (
              <tr>
                <td colSpan="8" className="py-12 text-center text-slate-500 font-sans italic">
                  No releases found for this application. Push code to branch main to trigger a release.
                </td>
              </tr>
            ) : (
              releases.map((rel) => {
                const isCurrent = rel.lifecycle === 'current';
                const isFailed = rel.lifecycle === 'failed' || rel.deployStatus === 'failed';
                const shortCommit = rel.shortSha || rel.commitSha?.substring(0, 7) || 'n/a';
                const isRollingBack = rollingBackId === rel._id;

                return (
                  <tr
                    key={rel._id}
                    className={`transition-colors ${
                      isCurrent
                        ? 'bg-brand-950/25 border-l-2 border-l-emerald-400'
                        : 'hover:bg-slate-800/30'
                    }`}
                  >
                    <td className="py-3.5 px-5 text-slate-400 truncate max-w-[140px]" title={rel._id}>
                      {rel._id}
                    </td>

                    <td className="py-3.5 px-4 font-bold text-slate-100">
                      <div className="flex items-center gap-1.5">
                        <GitCommit className="w-3.5 h-3.5 text-slate-500" />
                        <span className="font-mono text-brand-300">{shortCommit}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <LifecycleBadge lifecycle={rel.lifecycle} />
                    </td>

                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center gap-1.5 capitalize ${
                        rel.deployStatus === 'deployed' ? 'text-emerald-400' :
                        rel.deployStatus === 'failed' ? 'text-rose-400' :
                        rel.deployStatus === 'deploying' ? 'text-amber-400' : 'text-slate-400'
                      }`}>
                        {rel.deployStatus === 'deployed' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>}
                        {rel.deployStatus === 'deploying' && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping"></span>}
                        {rel.deployStatus === 'failed' && <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>}
                        <span>{rel.deployStatus}</span>
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-slate-300">
                      <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[11px]">
                        v{rel.configVersion || 1}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-slate-400 font-sans">
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                        {rel.strategy === 'kaniko' ? (
                          <>
                            <Package className="w-3 h-3 text-sky-400" />
                            <span>Dockerfile (Kaniko)</span>
                          </>
                        ) : (
                          <>
                            <Cpu className="w-3 h-3 text-violet-400" />
                            <span>Buildpack (Paketo)</span>
                          </>
                        )}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-slate-500 font-sans text-[11px]">
                      {rel.createdAt ? new Date(rel.createdAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      }) : '—'}
                    </td>

                    <td className="py-3.5 px-5 text-right">
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-sans text-emerald-400 font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                          <Check className="w-3 h-3" />
                          <span>Active</span>
                        </span>
                      ) : (
                        <button
                          disabled={isFailed || isRollingBack}
                          onClick={() => onTriggerRollback(rel._id, rel)}
                          className="px-3 py-1.5 text-xs font-sans bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-slate-800 text-slate-200 rounded-lg transition-all duration-150 flex items-center gap-1.5 ml-auto border border-slate-700/60 shadow-sm"
                          title={isFailed ? 'Cannot rollback to a failed release' : 'Rollback Deployment to this release version'}
                        >
                          <RotateCcw className={`w-3.5 h-3.5 ${isRollingBack ? 'animate-spin' : ''}`} />
                          <span>Rollback</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
