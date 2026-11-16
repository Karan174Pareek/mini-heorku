import React, { useState } from 'react';
import { Plus, X, Copy, Check, GitBranch, KeyRound, Shield, AlertCircle, RefreshCw, Terminal } from 'lucide-react';

export default function CreateAppModal({ isOpen, onClose, onCreated, token, onToast }) {
  const [slug, setSlug] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdInfo, setCreatedInfo] = useState(null);
  const [copiedField, setCopiedField] = useState(null);

  if (!isOpen) return null;

  const copyToClipboard = (text, field) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    if (onToast) onToast('Copied to clipboard!', 'success');
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanSlug = slug.trim().toLowerCase();
    if (!cleanSlug) return;

    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/apps', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ slug: cleanSlug }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create application');
      }

      setCreatedInfo(data);
      if (onToast) onToast(`App '${cleanSlug}' provisioned successfully!`, 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenApp = () => {
    if (createdInfo) {
      onCreated(createdInfo.slug);
      onClose();
    }
  };

  const gitRemoteCommand = createdInfo ? `git remote add pushr http://git:${createdInfo.pushToken}@git.pushr.localhost/${createdInfo.slug}.git` : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative overflow-hidden">
        {/* Glow accent */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-brand-600 via-violet-500 to-indigo-600"></div>

        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-500/10 border border-brand-500/30 flex items-center justify-center text-brand-400">
              <Plus className="w-4 h-4" />
            </div>
            <h3 className="text-lg font-bold text-white tracking-tight">Create New Application</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-400 mb-6 leading-relaxed">
          Provision a dedicated Kubernetes namespace (<code className="font-mono text-slate-300">apps-&lt;slug&gt;</code>) with NetworkPolicy isolation and a bare Git repository.
        </p>

        {error && (
          <div className="mb-4 p-3 bg-rose-950/50 border border-rose-800/80 rounded-xl text-xs text-rose-300 flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!createdInfo ? (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Application Slug (Name)
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  pattern="^[a-z0-9-]+$"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                  placeholder="my-awesome-service"
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-600 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/50 focus:border-brand-500 transition-all"
                />
              </div>
              <div className="flex items-center justify-between mt-2 text-[11px] text-slate-500">
                <span>RFC 1123 compliant: lowercase letters, numbers, hyphens.</span>
                <span className="font-mono text-slate-400">apps-{slug || 'app'}</span>
              </div>
            </div>

            {/* Quick Ingress & Git Preview */}
            {slug && (
              <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-1.5 text-xs font-mono">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-slate-500 font-sans text-[11px]">Domain:</span>
                  <span className="text-brand-300">https://{slug}.pushr.localhost</span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-slate-500 font-sans text-[11px]">Git Push:</span>
                  <span className="text-slate-300 truncate max-w-[280px]">git.pushr.localhost/{slug}.git</span>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800/80">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !slug.trim()}
                className="px-5 py-2 bg-gradient-to-r from-brand-600 to-violet-600 hover:from-brand-500 hover:to-violet-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-brand-500/25 transition-all flex items-center gap-2 disabled:opacity-50"
              >
                {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Create Application</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="p-3 bg-emerald-950/50 border border-emerald-800/70 rounded-xl text-emerald-300 text-xs flex items-center gap-2.5">
              <Check className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>Application <strong className="font-mono text-white">'{createdInfo.slug}'</strong> created and ready for deployment!</span>
            </div>

            <div className="space-y-3 text-xs">
              {/* Git Remote URL */}
              <div>
                <span className="text-slate-400 block font-semibold mb-1 text-[11px] uppercase tracking-wider">
                  Git Remote URL:
                </span>
                <div className="flex items-center gap-2 bg-slate-950 p-2.5 rounded-xl border border-slate-800 font-mono text-slate-300">
                  <span className="truncate flex-1">{createdInfo.gitUrl}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(createdInfo.gitUrl, 'gitUrl')}
                    className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
                    title="Copy Git URL"
                  >
                    {copiedField === 'gitUrl' ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Push Token */}
              <div>
                <span className="text-slate-400 block font-semibold mb-1 text-[11px] uppercase tracking-wider">
                  Push Token (Password):
                </span>
                <div className="flex items-center gap-2 bg-slate-950 p-2.5 rounded-xl border border-amber-900/40 font-mono text-amber-400">
                  <span className="truncate flex-1 font-semibold">{createdInfo.pushToken}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(createdInfo.pushToken, 'pushToken')}
                    className="p-1.5 hover:bg-slate-800 rounded-lg text-amber-400 hover:text-amber-200 transition-colors"
                    title="Copy push token"
                  >
                    {copiedField === 'pushToken' ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <span className="text-[11px] text-amber-500/90 mt-1 block font-medium">
                  Important: Save this token! It is stored securely hashed (SHA-256) and cannot be displayed again.
                </span>
              </div>

              {/* Quick CLI command */}
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800/80">
                <span className="text-[11px] text-slate-400 font-semibold block mb-1.5 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-slate-500" />
                  Quick Push Setup:
                </span>
                <pre className="text-[11px] font-mono text-slate-300 whitespace-pre-wrap select-all overflow-x-auto">
git remote add pushr {createdInfo.gitUrl}{'\n'}git push pushr main
                </pre>
              </div>
            </div>

            <div className="pt-4 flex justify-end border-t border-slate-800/80">
              <button
                type="button"
                onClick={handleOpenApp}
                className="px-5 py-2.5 bg-gradient-to-r from-brand-600 to-violet-600 hover:from-brand-500 hover:to-violet-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-brand-500/25 transition-all flex items-center gap-2"
              >
                <span>Open Application View</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
