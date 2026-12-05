import React from 'react';
import { GitCommit, RotateCcw, Terminal, AlertCircle, RefreshCw } from 'lucide-react';
import { LifecycleBadge } from './StatusBadge';
import { formatAbsoluteTime, formatRelativeTime, getPipelineStages, getShortSha } from '../lib/format';

export default function ReleaseTimeline({
  releases = [],
  rollingBackId = null,
  onTriggerRollback,
  onOpenBuildLogs,
  onRefresh,
  loading = false,
}) {
  return (
    <div className="panel-surface rounded-md overflow-hidden" data-testid="release-timeline">
      {/* Header Bar */}
      <div className="px-4 py-3 border-b border-hairline bg-elevated flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Release Timeline</h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Ordered newest first. Rollbacks redeploy the existing image and config snapshot without rebuilding.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="px-2.5 py-1.5 rounded bg-surface border border-hairline hover:border-hairline-strong text-xs font-medium text-ink-secondary hover:text-ink transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {releases.length === 0 ? (
        <div className="p-8 text-center space-y-2">
          <p className="text-xs font-medium text-ink">No releases recorded yet</p>
          <p className="text-xs text-ink-secondary font-mono">
            Push commits to branch main: git push pushr main
          </p>
        </div>
      ) : (
        <div className="p-3 sm:p-5">
          <ol className="relative border-l border-hairline ml-1.5 sm:ml-2 space-y-4 sm:space-y-5">
            {releases.map((rel) => {
              const sha = getShortSha(rel);
              const isCurrent = rel.lifecycle === 'current';
              const isFailed = rel.lifecycle === 'failed' || rel.deployStatus === 'failed' || rel.status === 'failed';
              const canRollback = !isCurrent && !isFailed && rel.status === 'succeeded' && Boolean(rel.image);
              const stages = getPipelineStages(rel);
              const isRollingBack = rollingBackId === rel._id;

              return (
                <li
                  key={rel._id}
                  data-testid={`release-item-${rel._id}`}
                  className="pl-3.5 sm:pl-5 relative"
                >
                  {/* Timeline Node Marker */}
                  <span
                    className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full border ${
                      isCurrent
                        ? 'bg-sem-success border-sem-success'
                        : isFailed
                        ? 'bg-sem-error border-sem-error'
                        : 'bg-surface border-hairline-strong'
                    }`}
                    aria-hidden="true"
                  />

                  <div
                    className={`p-3.5 rounded border transition-colors ${
                      isCurrent
                        ? 'bg-elevated/70 border-sem-success/40'
                        : isFailed
                        ? 'bg-surface border-sem-error/30'
                        : 'bg-surface border-hairline'
                    }`}
                  >
                    {/* Top Row: SHA, Lifecycle Badge, Time, Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-inset border border-hairline font-mono text-xs font-semibold text-ink">
                          <GitCommit className="w-3 h-3 text-ink-muted" />
                          <span>{sha}</span>
                        </span>

                        <LifecycleBadge lifecycle={rel.lifecycle} />

                        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-sm bg-inset border border-hairline text-ink-secondary tabular-nums">
                          v{rel.configVersion || 1}
                        </span>

                        <span className="text-[11px] font-mono text-ink-muted">
                          {rel.strategy || 'buildpack'}
                        </span>

                        <span
                          className="text-[11px] font-mono text-ink-muted tabular-nums"
                          title={formatAbsoluteTime(rel.createdAt)}
                        >
                          {formatRelativeTime(rel.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenBuildLogs?.(rel._id)}
                          className="px-2 py-1 rounded bg-inset border border-hairline hover:border-hairline-strong text-[11px] font-mono text-ink-secondary hover:text-ink transition-colors inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Terminal className="w-3 h-3" />
                          <span>Build Log</span>
                        </button>

                        {isCurrent ? (
                          <span className="px-2 py-1 rounded-sm bg-sem-success/10 border border-sem-success/35 text-[11px] font-mono text-sem-success">
                            Active
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canRollback || isRollingBack}
                            onClick={() => onTriggerRollback?.(rel)}
                            className="px-2.5 py-1 rounded bg-elevated hover:bg-inset border border-hairline-strong hover:border-accent disabled:opacity-35 disabled:cursor-not-allowed text-[11px] font-medium text-ink transition-colors inline-flex items-center gap-1 cursor-pointer"
                            title={
                              canRollback
                                ? 'Rollback to this release'
                                : 'Cannot rollback to a failed or unbuilt release'
                            }
                          >
                            <RotateCcw className={`w-3 h-3 ${isRollingBack ? 'animate-spin' : ''}`} />
                            <span>Rollback</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 4-Stage Pipeline Strip */}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                      {stages.map((st, idx) => {
                        let cls = 'bg-inset border-hairline text-ink-muted';
                        let dot = 'bg-ink-muted/50';
                        if (st.state === 'done') {
                          cls = 'bg-sem-success/10 border-sem-success/30 text-sem-success';
                          dot = 'bg-sem-success';
                        } else if (st.state === 'active') {
                          cls = 'bg-sem-warn/15 border-sem-warn/45 text-sem-warn';
                          dot = 'bg-sem-warn animate-pulse';
                        } else if (st.state === 'failed') {
                          cls = 'bg-sem-error/10 border-sem-error/40 text-sem-error';
                          dot = 'bg-sem-error';
                        }
                        return (
                          <React.Fragment key={st.key}>
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border ${cls}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${dot}`} aria-hidden="true" />
                              <span>{st.label}</span>
                            </span>
                            {idx < stages.length - 1 && (
                              <span className="text-ink-muted select-none" aria-hidden="true">
                                /
                              </span>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>

                    {/* Inline Failure Diagnostic */}
                    {isFailed && (
                      <div
                        role="alert"
                        className="mt-3 px-2.5 py-2 rounded-sm bg-sem-error/10 border border-sem-error/30 text-xs font-mono text-sem-error flex items-start gap-2"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span className="break-words">
                          {rel.error || (rel.status === 'failed' ? 'Build failed' : 'Rollout failed')}
                        </span>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
