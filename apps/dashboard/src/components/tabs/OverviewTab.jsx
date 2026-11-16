import React, { useState } from 'react';
import { ExternalLink, Copy, Check, Terminal, Shield, Cpu, HardDrive, CheckCircle2, Globe, GitBranch } from 'lucide-react';
import StatusBadge from '../StatusBadge';

export default function OverviewTab({ app, releases, configVersion, onToast }) {
  const [copiedKey, setCopiedKey] = useState(null);

  const copyToClipboard = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    if (onToast) onToast('Copied to clipboard!', 'success');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const domain = `https://${app.slug}.pushr.localhost`;
  const gitUrl = `http://git.pushr.localhost/${app.slug}.git`;
  const latestRelease = releases && releases.length > 0 ? releases[0] : null;

  return (
    <div className="space-y-6">
      {/* Hero Overview Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Status Card */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Deployment State</span>
            <StatusBadge status={app.deployStatus} />
          </div>
          <div>
            <div className="text-xl font-bold text-white mb-1">
              {app.deployStatus === 'deployed' ? 'Running & Healthy' : app.deployStatus === 'deploying' ? 'Rolling Update Active' : 'Idle / Pending'}
            </div>
            <p className="text-xs text-slate-400">
              Namespace: <code className="font-mono text-brand-300">apps-{app.slug}</code>
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span>Replicas: 2/2 Pods</span>
            <span className="text-emerald-400 font-medium">Zero-Downtime</span>
          </div>
        </div>

        {/* Public Ingress Domain Card */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Public Domain</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
              HTTPS TLS
            </span>
          </div>
          <div>
            <a
              href={domain}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-bold text-brand-300 hover:text-brand-200 transition-colors flex items-center gap-1.5 font-mono mb-1 truncate"
            >
              <span>{app.slug}.pushr.localhost</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
            <p className="text-xs text-slate-400">
              Traefik edge router with cert-manager automated certificates.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
            <button
              onClick={() => copyToClipboard(domain, 'domain')}
              className="text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
            >
              {copiedKey === 'domain' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'domain' ? 'Copied' : 'Copy URL'}</span>
            </button>
            <a href={`${domain}/health`} target="_blank" rel="noreferrer" className="text-brand-400 hover:underline">
              Test /health
            </a>
          </div>
        </div>

        {/* Config & Commit Card */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Active Release</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-400 border border-brand-500/20 font-mono">
              v{configVersion}
            </span>
          </div>
          <div>
            <div className="text-base font-bold text-white font-mono mb-1">
              {latestRelease?.shortSha || latestRelease?.commitSha?.substring(0, 7) || 'No release yet'}
            </div>
            <p className="text-xs text-slate-400 truncate">
              {latestRelease?.strategy === 'kaniko' ? 'Dockerfile Builder (Kaniko)' : 'Cloud Native Buildpack (Paketo)'}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span>Secret: {app.slug}-env-v{configVersion}</span>
            <span className="text-slate-500">{releases?.length || 0} total releases</span>
          </div>
        </div>
      </div>

      {/* Git Push Instructions Card */}
      <div className="glass-panel rounded-2xl p-6 relative overflow-hidden">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-brand-400">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Push-to-Deploy Git Endpoint</h3>
              <p className="text-xs text-slate-400">Push to this remote on branch main to trigger automated container builds and rollouts.</p>
            </div>
          </div>
          <button
            onClick={() => copyToClipboard(`git remote add pushr ${gitUrl}\ngit push pushr main`, 'gitcmd')}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
          >
            {copiedKey === 'gitcmd' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedKey === 'gitcmd' ? 'Copied Snippet' : 'Copy Commands'}</span>
          </button>
        </div>

        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-200 space-y-2">
          <div className="flex items-center justify-between text-slate-400 text-[11px]">
            <span># Add the bare Git remote</span>
            <button onClick={() => copyToClipboard(`git remote add pushr ${gitUrl}`, 'cmd1')} className="hover:text-white">
              {copiedKey === 'cmd1' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            </button>
          </div>
          <div className="text-brand-300">git remote add pushr {gitUrl}</div>
          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-slate-400 text-[11px]">
            <span># Push main branch (uses HTTP Basic authentication with your push token)</span>
            <button onClick={() => copyToClipboard(`git push pushr main`, 'cmd2')} className="hover:text-white">
              {copiedKey === 'cmd2' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            </button>
          </div>
          <div className="text-emerald-400">git push pushr main</div>
        </div>
      </div>

      {/* Cluster Security & Policy Overview */}
      <div className="glass-panel rounded-2xl p-6">
        <h3 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-400" />
          <span>Multi-Tenant Hardening & Container Policies</span>
        </h3>
        <p className="text-xs text-slate-400 mb-4">
          All pods in this application namespace are automatically governed by Kubernetes security boundaries.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono">
          <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase block font-semibold">Execution User</span>
            <span className="text-slate-200 font-bold">non-root (uid: 1000)</span>
            <span className="text-[10px] text-emerald-400/90 block mt-1">✓ PrivEscalation: false</span>
          </div>

          <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase block font-semibold">Root Filesystem</span>
            <span className="text-slate-200 font-bold">readOnlyRootFilesystem</span>
            <span className="text-[10px] text-emerald-400/90 block mt-1">✓ /tmp emptyDir writable</span>
          </div>

          <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase block font-semibold">Network Policy</span>
            <span className="text-slate-200 font-bold">isolation-policy</span>
            <span className="text-[10px] text-emerald-400/90 block mt-1">✓ Cross-tenant blocked</span>
          </div>

          <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase block font-semibold">Resource Boundaries</span>
            <span className="text-slate-200 font-bold">LimitRange default</span>
            <span className="text-[10px] text-slate-400 block mt-1">cpu: 500m / mem: 512Mi</span>
          </div>
        </div>
      </div>
    </div>
  );
}
