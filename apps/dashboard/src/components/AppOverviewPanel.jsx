import React, { useState } from 'react';
import { Shield, Copy, Check } from 'lucide-react';

export default function AppOverviewPanel({ slug, onToast }) {
  const [copied, setCopied] = useState(false);
  const gitCmd = `git remote add pushr http://git.pushr.localhost/${slug}.git\ngit push pushr main`;

  const handleCopy = () => {
    navigator.clipboard.writeText(gitCmd);
    setCopied(true);
    onToast?.('Copied Git commands', 'info');
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="panel-surface rounded-md p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Git Remote & Deploy</h2>
          <button
            type="button"
            onClick={handleCopy}
            className="text-[11px] font-mono text-ink-secondary hover:text-ink inline-flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-sem-success" /> : <Copy className="w-3 h-3" />}
            <span>Copy</span>
          </button>
        </div>
        <pre className="p-3 bg-inset border border-hairline rounded font-mono text-xs text-ink-secondary overflow-x-auto">
          {gitCmd}
        </pre>
      </div>

      <div className="panel-surface rounded-md p-4 space-y-3">
        <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
          <Shield className="w-4 h-4 text-sem-success" />
          <span>Namespace Runtime Controls</span>
        </h2>
        <dl className="divide-y divide-hairline text-xs font-mono">
          <div className="py-1.5 flex justify-between gap-4">
            <dt className="text-ink-muted">SecurityContext</dt>
            <dd className="text-ink-secondary">runAsNonRoot (uid 1000)</dd>
          </div>
          <div className="py-1.5 flex justify-between gap-4">
            <dt className="text-ink-muted">Root Filesystem</dt>
            <dd className="text-ink-secondary">readOnlyRootFilesystem + /tmp</dd>
          </div>
          <div className="py-1.5 flex justify-between gap-4">
            <dt className="text-ink-muted">NetworkPolicy</dt>
            <dd className="text-ink-secondary">isolation-policy (ingress Traefik)</dd>
          </div>
          <div className="py-1.5 flex justify-between gap-4">
            <dt className="text-ink-muted">Container Limits</dt>
            <dd className="text-ink-secondary">500m CPU / 512Mi Mem</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
