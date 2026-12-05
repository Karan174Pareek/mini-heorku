import React, { useState, useMemo, useCallback } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { ExternalLink, AlertCircle, RefreshCw, Copy, Check } from 'lucide-react';
import AppShell from '../components/AppShell';
import StatusBadge from '../components/StatusBadge';
import ReleaseTimeline from '../components/ReleaseTimeline';
import LogViewer from '../components/LogViewer';
import EnvEditor from '../components/EnvEditor';
import AppOverviewPanel from '../components/AppOverviewPanel';
import RollbackDialog from '../components/RollbackDialog';
import { TimelineSkeleton } from '../components/Skeletons';
import { useApps } from '../hooks/useApps';
import { useReleases } from '../hooks/useReleases';
import { useConfig } from '../hooks/useConfig';
import { getShortSha, formatRelativeTime } from '../lib/format';

const TABS = [
  { id: 'releases', label: 'Releases' },
  { id: 'logs', label: 'Live Logs' },
  { id: 'env', label: 'Environment Config' },
  { id: 'overview', label: 'Overview' },
];

export default function AppDetailPage({ onToast }) {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'releases';

  const { apps } = useApps();
  const { app, releases, loading, error, reload, rollback } = useReleases(slug);
  const { keys, configVersion, loading: configLoading, applyChanges, reload: reloadConfig } = useConfig(slug);

  const [logMode, setLogMode] = useState('runtime');
  const [selectedBuildReleaseId, setSelectedBuildReleaseId] = useState(null);
  const [rollbackTarget, setRollbackTarget] = useState(null);
  const [rollingBackId, setRollingBackId] = useState(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const currentRelease = useMemo(
    () => releases.find((r) => r.lifecycle === 'current') || app?.currentRelease || releases[0] || null,
    [releases, app]
  );

  const setTab = (tabId) => {
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const handleOpenBuildLogs = useCallback(
    (releaseId) => {
      setSelectedBuildReleaseId(releaseId);
      setLogMode('build');
      setSearchParams({ tab: 'logs' }, { replace: true });
    },
    [setSearchParams]
  );

  const handleConfirmRollback = async (releaseId) => {
    setRollingBackId(releaseId);
    try {
      await rollback(releaseId);
      await reloadConfig();
      setRollbackTarget(null);
      onToast?.('Rollback complete — active release updated', 'success');
    } catch (err) {
      onToast?.(err.message || 'Rollback failed', 'error');
    } finally {
      setRollingBackId(null);
    }
  };

  const handleSaveConfig = async (changes) => {
    await applyChanges(changes);
    await reload();
  };

  const liveUrl = `https://${slug}.pushr.localhost`;

  return (
    <AppShell
      breadcrumbs={[{ label: 'applications', to: '/apps' }, { label: slug }]}
      apps={apps}
    >
      <div className="space-y-5">
        {/* Service Summary Bar */}
        <div className="panel-surface rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-bold font-mono text-ink tracking-tight">{slug}</h1>
              {app && <StatusBadge status={app.deployStatus} />}
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-sm bg-inset border border-hairline text-ink-secondary">
                v{configVersion}
              </span>
              {currentRelease && (
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-sm bg-inset border border-hairline text-ink-secondary">
                  {getShortSha(currentRelease)}
                </span>
              )}
            </div>
            <div className="text-xs font-mono text-ink-muted flex flex-wrap items-center gap-2">
              <span>namespace: apps-{slug}</span>
              {app?.deployedAt && <span>· deployed {formatRelativeTime(app.deployedAt)}</span>}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(liveUrl);
                setCopiedUrl(true);
                onToast?.(`Copied ${liveUrl}`, 'info');
                setTimeout(() => setCopiedUrl(false), 1800);
              }}
              className="px-2.5 py-1.5 rounded bg-inset border border-hairline hover:border-hairline-strong text-xs font-mono text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-sem-success" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{slug}.pushr.localhost</span>
              <span className="sm:hidden">Copy URL</span>
            </button>
            <a
              href={liveUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open ${liveUrl}`}
              className="p-1.5 rounded bg-elevated border border-hairline-strong hover:border-accent text-ink hover:text-accent transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div role="tablist" aria-label="Application sections" className="flex items-center gap-1 border-b border-hairline overflow-x-auto">
          {TABS.map((t) => {
            const selected = activeTab === t.id;
            const badge =
              t.id === 'releases' ? releases.length : t.id === 'env' ? `v${configVersion}` : null;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  if (t.id === 'logs' && activeTab !== 'logs') setLogMode('runtime');
                  setTab(t.id);
                }}
                className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-2 cursor-pointer ${
                  selected
                    ? 'border-accent text-ink'
                    : 'border-transparent text-ink-secondary hover:text-ink'
                }`}
              >
                <span>{t.label}</span>
                {badge !== null && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-sm bg-elevated border border-hairline text-ink-muted tabular-nums">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Error Recovery */}
        {error && (
          <div role="alert" className="panel-surface border-sem-error/45 rounded-md p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-mono text-sem-error">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link to="/apps" className="px-3 py-1.5 rounded bg-elevated border border-hairline text-xs text-ink-secondary">
                All Apps
              </Link>
              <button
                type="button"
                onClick={reload}
                className="px-3 py-1.5 rounded bg-accent text-accent-fg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        )}

        {/* Active View */}
        {loading && !app ? (
          <TimelineSkeleton />
        ) : (
          <>
            {activeTab === 'releases' && (
              <ReleaseTimeline
                releases={releases}
                rollingBackId={rollingBackId}
                onTriggerRollback={(rel) => setRollbackTarget(rel)}
                onOpenBuildLogs={handleOpenBuildLogs}
                onRefresh={reload}
                loading={loading}
              />
            )}

            {activeTab === 'logs' && (
              <LogViewer
                slug={slug}
                releases={releases}
                initialMode={logMode}
                initialReleaseId={selectedBuildReleaseId}
                onToast={onToast}
              />
            )}

            {activeTab === 'env' && (
              <EnvEditor
                slug={slug}
                keys={keys}
                configVersion={configVersion}
                loading={configLoading}
                onSave={handleSaveConfig}
                onToast={onToast}
              />
            )}

            {activeTab === 'overview' && <AppOverviewPanel slug={slug} onToast={onToast} />}
          </>
        )}
      </div>

      <RollbackDialog
        open={Boolean(rollbackTarget)}
        onOpenChange={(next) => { if (!next) setRollbackTarget(null); }}
        currentRelease={currentRelease}
        targetRelease={rollbackTarget}
        onConfirm={handleConfirmRollback}
        loading={Boolean(rollingBackId)}
      />
    </AppShell>
  );
}
