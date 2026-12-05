import React, { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Check, ExternalLink, Terminal, ArrowUpRight } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { formatRelativeTime, getShortSha } from '../lib/format';

const AppsTable = memo(function AppsTable({ apps, onToast }) {
  const [copiedSlug, setCopiedSlug] = useState(null);

  const handleCopyUrl = (e, slug) => {
    e.preventDefault();
    e.stopPropagation();
    const url = `https://${slug}.pushr.localhost`;
    navigator.clipboard.writeText(url);
    setCopiedSlug(slug);
    onToast?.(`Copied ${url}`, 'info');
    setTimeout(() => setCopiedSlug(null), 1800);
  };

  return (
    <div className="panel-surface rounded-md overflow-hidden" data-testid="apps-table">
      {/* Desktop Dense Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-hairline bg-elevated text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <th className="py-2.5 px-4">Application</th>
              <th className="py-2.5 px-4">Endpoint</th>
              <th className="py-2.5 px-4">Status</th>
              <th className="py-2.5 px-4">Release</th>
              <th className="py-2.5 px-4">Config</th>
              <th className="py-2.5 px-4">Last Deployed</th>
              <th className="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline text-[13px]">
            {apps.map((app) => {
              const sha = getShortSha(app.currentRelease);
              const cfgVer = app.currentConfigVersion || 1;
              const deployedTime = formatRelativeTime(app.deployedAt || app.currentRelease?.createdAt || app.createdAt);
              const liveUrl = `https://${app.slug}.pushr.localhost`;

              return (
                <tr
                  key={app._id || app.slug}
                  data-testid={`app-row-${app.slug}`}
                  className="hover:bg-elevated/60 transition-colors duration-150"
                >
                  <td className="py-2.5 px-4 font-mono font-medium text-ink">
                    <Link
                      to={`/apps/${app.slug}`}
                      className="hover:text-accent transition-colors inline-flex items-center gap-1.5"
                    >
                      <span>{app.slug}</span>
                    </Link>
                  </td>

                  <td className="py-2.5 px-4 font-mono text-xs text-ink-secondary">
                    <div className="inline-flex items-center gap-1.5 max-w-[260px]">
                      <a
                        href={liveUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="truncate hover:text-ink transition-colors"
                      >
                        {app.slug}.pushr.localhost
                      </a>
                      <button
                        type="button"
                        onClick={(e) => handleCopyUrl(e, app.slug)}
                        aria-label={`Copy URL for ${app.slug}`}
                        className="p-1 rounded hover:bg-elevated text-ink-muted hover:text-ink transition-colors cursor-pointer shrink-0"
                      >
                        {copiedSlug === app.slug ? (
                          <Check className="w-3 h-3 text-sem-success" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </td>

                  <td className="py-2.5 px-4">
                    <StatusBadge status={app.deployStatus} />
                  </td>

                  <td className="py-2.5 px-4 font-mono text-xs tabular-nums">
                    <span className="px-1.5 py-0.5 rounded-sm bg-inset border border-hairline text-ink-secondary">
                      {sha}
                    </span>
                  </td>

                  <td className="py-2.5 px-4 font-mono text-xs text-ink-secondary tabular-nums">
                    v{cfgVer}
                  </td>

                  <td className="py-2.5 px-4 font-mono text-xs text-ink-muted tabular-nums">
                    {deployedTime}
                  </td>

                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Link
                        to={`/apps/${app.slug}?tab=logs`}
                        className="px-2 py-1 rounded bg-inset border border-hairline hover:border-hairline-strong text-[11px] font-mono text-ink-secondary hover:text-ink transition-colors inline-flex items-center gap-1"
                        title="Open logs"
                      >
                        <Terminal className="w-3 h-3" />
                        <span>Logs</span>
                      </Link>
                      <Link
                        to={`/apps/${app.slug}`}
                        className="px-2 py-1 rounded bg-elevated border border-hairline-strong hover:border-accent text-[11px] font-medium text-ink hover:text-accent transition-colors inline-flex items-center gap-1"
                      >
                        <span>Inspect</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Rows (< md) */}
      <div className="md:hidden divide-y divide-hairline">
        {apps.map((app) => {
          const sha = getShortSha(app.currentRelease);
          const cfgVer = app.currentConfigVersion || 1;
          const deployedTime = formatRelativeTime(app.deployedAt || app.currentRelease?.createdAt || app.createdAt);

          return (
            <div key={app._id || app.slug} className="p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Link to={`/apps/${app.slug}`} className="font-mono text-sm font-semibold text-ink hover:text-accent truncate">
                  {app.slug}
                </Link>
                <StatusBadge status={app.deployStatus} />
              </div>

              <div className="flex items-center justify-between gap-2 text-xs font-mono text-ink-secondary">
                <span className="truncate">{app.slug}.pushr.localhost</span>
                <button
                  type="button"
                  onClick={(e) => handleCopyUrl(e, app.slug)}
                  aria-label={`Copy URL for ${app.slug}`}
                  className="p-1 text-ink-muted hover:text-ink cursor-pointer shrink-0"
                >
                  {copiedSlug === app.slug ? <Check className="w-3.5 h-3.5 text-sem-success" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted pt-1">
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 bg-inset border border-hairline rounded-sm text-ink-secondary">{sha}</span>
                  <span>v{cfgVer}</span>
                  <span>·</span>
                  <span>{deployedTime}</span>
                </div>
                <div className="flex items-center gap-2">
                  <a href={`https://${app.slug}.pushr.localhost`} target="_blank" rel="noreferrer" aria-label={`Open ${app.slug}`} className="text-ink-secondary hover:text-ink">
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <Link to={`/apps/${app.slug}`} className="text-accent font-sans font-medium">
                    Open
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

export default AppsTable;
