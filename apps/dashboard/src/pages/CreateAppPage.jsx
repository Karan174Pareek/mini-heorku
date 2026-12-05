import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Copy, AlertCircle, RefreshCw } from 'lucide-react';
import AppShell from '../components/AppShell';
import { api } from '../lib/api';
import { useApps } from '../hooks/useApps';

export default function CreateAppPage({ onToast }) {
  const navigate = useNavigate();
  const { apps, reload } = useApps();

  const [slug, setSlug] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdInfo, setCreatedInfo] = useState(null);
  const [copiedField, setCopiedField] = useState(null);

  const copyText = (text, field) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    onToast?.('Copied to clipboard', 'info');
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const clean = slug.trim().toLowerCase();
    if (!clean) return;
    setError('');
    setSubmitting(true);
    try {
      const data = await api.post('/api/apps', { slug: clean });
      setCreatedInfo(data);
      reload();
      onToast?.(`Provisioned ${clean}`, 'success');
    } catch (err) {
      setError(err.message || 'Failed to create application');
    } finally {
      setSubmitting(false);
    }
  };

  const pushSnippet = createdInfo
    ? `git remote add pushr http://git:${createdInfo.pushToken}@git.pushr.localhost/${createdInfo.slug}.git\ngit push pushr main`
    : '';

  return (
    <AppShell
      breadcrumbs={[{ label: 'applications', to: '/apps' }, { label: 'new' }]}
      apps={apps}
    >
      <div className="max-w-2xl space-y-5">
        <div className="flex items-center gap-3">
          <Link
            to="/apps"
            aria-label="Back to applications"
            className="p-1.5 rounded bg-surface border border-hairline hover:border-hairline-strong text-ink-secondary hover:text-ink transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold text-ink tracking-tight">Create Application</h1>
            <p className="text-xs text-ink-secondary">
              Provision a bare Git repository and isolated Kubernetes namespace.
            </p>
          </div>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className={`px-2 py-0.5 rounded-sm border ${!createdInfo ? 'border-accent text-accent bg-accent-subtle' : 'border-sem-success/40 text-sem-success bg-sem-success/10'}`}>
            1. Configure slug
          </span>
          <span className="text-ink-muted">/</span>
          <span className={`px-2 py-0.5 rounded-sm border ${createdInfo ? 'border-accent text-accent bg-accent-subtle' : 'border-hairline text-ink-muted bg-surface'}`}>
            2. Git remote & push
          </span>
        </div>

        {error && (
          <div role="alert" className="p-3 bg-sem-error/10 border border-sem-error/35 rounded text-xs font-mono text-sem-error flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!createdInfo ? (
          <form onSubmit={handleCreate} className="panel-surface rounded-md p-5 space-y-4">
            <div>
              <label htmlFor="app-slug-input" className="block text-[11px] font-semibold uppercase tracking-wider text-ink-secondary mb-1.5">
                Application Slug
              </label>
              <input
                id="app-slug-input"
                type="text"
                required
                autoFocus
                pattern="^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="my-awesome-service"
                className="w-full px-3 py-2 bg-inset border border-hairline rounded text-xs font-mono text-ink placeholder-ink-muted focus:outline-none focus:border-accent"
              />
              <p className="text-[11px] text-ink-muted mt-1.5">
                RFC 1123 DNS label: lowercase alphanumeric and hyphens, 1-63 chars.
              </p>
            </div>

            <div className="bg-inset border border-hairline rounded p-3 space-y-1.5 text-xs font-mono">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted font-sans">Namespace</span>
                <span className="text-ink-secondary">apps-{slug || '<slug>'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted font-sans">Public URL</span>
                <span className="text-ink-secondary">https://{slug || '<slug>'}.pushr.localhost</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted font-sans">Git Remote</span>
                <span className="text-ink-secondary">http://git.pushr.localhost/{slug || '<slug>'}.git</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline">
              <Link
                to="/apps"
                className="px-3.5 py-2 rounded bg-elevated border border-hairline text-xs text-ink-secondary hover:text-ink"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting || !slug.trim()}
                className="px-4 py-2 rounded bg-accent hover:bg-accent-hover text-accent-fg text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Create Application</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="panel-surface rounded-md p-5 space-y-4">
            <div className="p-3 rounded bg-sem-success/10 border border-sem-success/35 text-xs font-mono text-sem-success flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>Application '{createdInfo.slug}' provisioned.</span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary mb-1">
                  Git Remote URL
                </div>
                <div className="flex items-center gap-2 bg-inset border border-hairline rounded px-3 py-2 font-mono text-ink">
                  <span className="truncate flex-1">{createdInfo.gitUrl}</span>
                  <button
                    type="button"
                    onClick={() => copyText(createdInfo.gitUrl, 'gitUrl')}
                    aria-label="Copy Git Remote URL"
                    className="p-1 rounded hover:bg-elevated text-ink-muted hover:text-ink cursor-pointer"
                  >
                    {copiedField === 'gitUrl' ? <Check className="w-3.5 h-3.5 text-sem-success" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary mb-1">
                  Push Token (shown once)
                </div>
                <div className="flex items-center gap-2 bg-inset border border-sem-warn/40 rounded px-3 py-2 font-mono text-sem-warn">
                  <span className="truncate flex-1">{createdInfo.pushToken}</span>
                  <button
                    type="button"
                    onClick={() => copyText(createdInfo.pushToken, 'pushToken')}
                    aria-label="Copy Push Token"
                    className="p-1 rounded hover:bg-elevated text-sem-warn cursor-pointer"
                  >
                    {copiedField === 'pushToken' ? <Check className="w-3.5 h-3.5 text-sem-success" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                    Add Remote & Push
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(pushSnippet, 'pushCmd')}
                    className="text-[11px] font-mono text-ink-secondary hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedField === 'pushCmd' ? <Check className="w-3 h-3 text-sem-success" /> : <Copy className="w-3 h-3" />}
                    <span>Copy commands</span>
                  </button>
                </div>
                <pre className="p-3 bg-inset border border-hairline rounded font-mono text-[11px] text-ink whitespace-pre-wrap break-all select-all">
                  {pushSnippet}
                </pre>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => navigate(`/apps/${createdInfo.slug}`)}
                className="px-4 py-2 rounded bg-accent hover:bg-accent-hover text-accent-fg text-xs font-semibold cursor-pointer"
              >
                Open Application View
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
