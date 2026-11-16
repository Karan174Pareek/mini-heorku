import React, { useState } from 'react';
import { Settings, Plus, Trash2, KeyRound, Eye, EyeOff, ShieldCheck, RefreshCw, AlertCircle, FileText } from 'lucide-react';

export default function ConfigTab({ slug, token, configKeys, configVersion, onRefresh, onToast }) {
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showValues, setShowValues] = useState({});

  const toggleShow = (key) => {
    setShowValues((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSetConfig = async (e) => {
    e.preventDefault();
    const cleanKey = newKey.trim().toUpperCase();
    const cleanVal = newVal.trim();
    if (!cleanKey || !cleanVal) return;

    setError('');
    setLoading(true);

    try {
      const res = await fetch(`/api/apps/${slug}/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ envVars: { [cleanKey]: cleanVal } }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to update config');
      }

      setNewKey('');
      setNewVal('');
      if (onToast) onToast(`Key '${cleanKey}' updated! Rolling restart initiated (v${configVersion + 1}).`, 'success');
      onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteConfigKey = async (key) => {
    if (!confirm(`Delete environment variable '${key}'? This will trigger a rolling restart.`)) return;

    try {
      const res = await fetch(`/api/apps/${slug}/config/${key}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete config key');
      }

      if (onToast) onToast(`Key '${key}' deleted! Rolling restart initiated.`, 'info');
      onRefresh();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Set Config Key Form */}
      <div className="glass-panel rounded-2xl p-6 shadow-2xl relative overflow-hidden">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-8 h-8 rounded-lg bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-brand-400">
            <KeyRound className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-white tracking-tight">Add or Update Environment Variable</h3>
        </div>

        <p className="text-xs text-slate-400 mb-5 leading-relaxed">
          Config changes create a new immutable Kubernetes Secret (<code className="font-mono text-brand-300 font-bold">v{configVersion + 1}</code>) and perform a rolling restart with zero downtime.
        </p>

        {error && (
          <div className="mb-4 p-3 bg-rose-950/50 border border-rose-800/80 rounded-xl text-xs text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSetConfig} className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <input
              type="text"
              required
              placeholder="KEY (e.g. DATABASE_URL)"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value.toUpperCase())}
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500/50 focus:border-brand-500 transition-all uppercase"
            />
          </div>

          <div className="flex-1">
            <input
              type="password"
              required
              placeholder="VALUE"
              value={newVal}
              onChange={(e) => setNewVal(e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500/50 focus:border-brand-500 transition-all"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !newKey.trim() || !newVal.trim()}
            className="px-5 py-2.5 bg-gradient-to-r from-brand-600 to-violet-600 hover:from-brand-500 hover:to-violet-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-brand-500/25 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
          >
            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            <span>Set Key</span>
          </button>
        </form>
      </div>

      {/* Configured Keys Card */}
      <div className="glass-panel rounded-2xl overflow-hidden shadow-2xl">
        <div className="p-5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                Configured Keys in Secret <code className="font-mono text-brand-300 font-bold">{slug}-env-v{configVersion}</code>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Values are encrypted at rest and masked in compliance with Pushr secret hygiene rules.
              </p>
            </div>
          </div>

          <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-400">
            {configKeys.length} {configKeys.length === 1 ? 'variable' : 'variables'} configured
          </span>
        </div>

        {configKeys.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 italic">
            No custom environment variables set. App runs with default container environment.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {configKeys.map((key) => (
              <div
                key={key}
                className="p-4 flex items-center justify-between text-xs font-mono hover:bg-slate-800/25 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="font-bold text-slate-100">{key}</span>
                  <span className="text-slate-500 bg-slate-950 px-2 py-0.5 rounded-md border border-slate-800 text-[11px]">
                    •••••••••••• (masked)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleDeleteConfigKey(key)}
                    className="p-1.5 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 rounded-lg transition-colors"
                    title={`Delete variable '${key}'`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
