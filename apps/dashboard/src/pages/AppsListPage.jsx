import React, { useState, useMemo, useRef, useEffect, startTransition } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RefreshCw, Search, AlertCircle } from 'lucide-react';
import AppShell from '../components/AppShell';
import AppsTable from '../components/AppsTable';
import { AppsTableSkeleton } from '../components/Skeletons';
import { useApps } from '../hooks/useApps';

export default function AppsListPage({ onToast }) {
  const { apps, loading, error, reload } = useApps();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const counts = useMemo(() => {
    const c = { all: apps.length, deployed: 0, deploying: 0, failed: 0 };
    for (const app of apps) {
      if (app.deployStatus === 'deployed') c.deployed += 1;
      else if (app.deployStatus === 'deploying') c.deploying += 1;
      else if (app.deployStatus === 'failed') c.failed += 1;
    }
    return c;
  }, [apps]);

  const filteredApps = useMemo(() => {
    return apps.filter((app) => {
      const matchesStatus = statusFilter === 'all' || app.deployStatus === statusFilter;
      const matchesQuery = !searchQuery || app.slug.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesStatus && matchesQuery;
    });
  }, [apps, statusFilter, searchQuery]);

  return (
    <AppShell breadcrumbs={[{ label: 'applications' }]} apps={apps}>
      <div className="space-y-5">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold text-ink tracking-tight">Applications</h1>
              <span className="text-xs font-mono px-1.5 py-0.5 rounded-sm bg-surface border border-hairline text-ink-secondary tabular-nums">
                {apps.length}
              </span>
            </div>
            <p className="text-xs text-ink-secondary mt-0.5">
              Tenant services running in isolated Kubernetes namespaces.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={reload}
              disabled={loading}
              aria-label="Refresh applications"
              className="p-2 rounded bg-surface border border-hairline hover:border-hairline-strong text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <Link
              to="/apps/new"
              data-testid="create-app-btn"
              className="px-3.5 py-2 rounded bg-accent hover:bg-accent-hover text-accent-fg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create App</span>
            </Link>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        {apps.length > 0 && (
          <div className="panel-surface rounded-md px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 flex-wrap">
              {[
                { key: 'all', label: 'All', count: counts.all },
                { key: 'deployed', label: 'Live', count: counts.deployed, dot: 'bg-sem-success' },
                { key: 'deploying', label: 'Deploying', count: counts.deploying, dot: 'bg-sem-warn' },
                { key: 'failed', label: 'Failed', count: counts.failed, dot: 'bg-sem-error' },
              ].map((item) => {
                const active = statusFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => startTransition(() => setStatusFilter(item.key))}
                    className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-elevated text-ink border border-hairline-strong'
                        : 'text-ink-secondary hover:text-ink border border-transparent'
                    }`}
                  >
                    {item.dot && <span className={`w-1.5 h-1.5 rounded-full ${item.dot}`} aria-hidden="true" />}
                    <span>{item.label}</span>
                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">{item.count}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                aria-label="Filter applications"
                placeholder="Filter by slug... (/)"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  startTransition(() => setSearchQuery(val));
                }}
                className="pl-8 pr-3 py-1 bg-inset border border-hairline rounded text-xs font-mono text-ink placeholder-ink-muted focus:outline-none focus:border-accent w-full sm:w-56"
              />
            </div>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div role="alert" data-testid="apps-error-banner" className="panel-surface border-sem-error/45 rounded-md p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-xs font-mono text-sem-error">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={reload}
              className="px-3 py-1.5 rounded bg-elevated border border-hairline-strong text-xs text-ink hover:border-accent cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Data States */}
        {loading && apps.length === 0 ? (
          <AppsTableSkeleton />
        ) : !error && apps.length === 0 ? (
          <div data-testid="apps-empty-state" className="panel-surface rounded-md p-6 sm:p-8 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">No applications provisioned</h2>
              <p className="text-xs text-ink-secondary mt-1">
                Create an application to initialize a bare Git repository and isolated <code className="font-mono text-ink">apps-&lt;slug&gt;</code> namespace, or run via CLI:
              </p>
            </div>
            <pre className="p-3 bg-inset border border-hairline rounded font-mono text-xs text-ink-secondary overflow-x-auto">
              node apps/cli/bin/pushr.js apps:create my-app{'\n'}git push pushr main
            </pre>
            <div>
              <Link
                to="/apps/new"
                className="px-3.5 py-2 rounded bg-accent hover:bg-accent-hover text-accent-fg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First App</span>
              </Link>
            </div>
          </div>
        ) : filteredApps.length === 0 && apps.length > 0 ? (
          <div className="panel-surface rounded-md p-8 text-center space-y-3">
            <p className="text-xs font-mono text-ink-secondary">
              No services match current filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="px-3 py-1.5 rounded bg-elevated border border-hairline text-xs text-ink cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : filteredApps.length > 0 ? (
          <AppsTable apps={filteredApps} onToast={onToast} />
        ) : null}
      </div>
    </AppShell>
  );
}
