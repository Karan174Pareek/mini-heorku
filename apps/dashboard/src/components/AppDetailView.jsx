import React, { useState, useEffect } from 'react';
import { ArrowLeft, ExternalLink, RefreshCw, History, Terminal, Settings, Activity, Sparkles, LayoutDashboard } from 'lucide-react';
import StatusBadge from './StatusBadge';
import OverviewTab from './tabs/OverviewTab';
import ReleasesTab from './tabs/ReleasesTab';
import LogsTab from './tabs/LogsTab';
import ConfigTab from './tabs/ConfigTab';
import MetricsTab from './tabs/MetricsTab';
import RollbackModal from './RollbackModal';

export default function AppDetailView({ slug, token, onBack, onToast }) {
  const [app, setApp] = useState(null);
  const [activeTab, setActiveTab] = useState('releases'); // 'overview' | 'releases' | 'logs' | 'config' | 'metrics'
  const [releases, setReleases] = useState([]);
  const [configKeys, setConfigKeys] = useState([]);
  const [configVersion, setConfigVersion] = useState(1);
  const [loading, setLoading] = useState(true);

  // Rollback Modal State
  const [rollbackConfirmId, setRollbackConfirmId] = useState(null);
  const [targetReleaseDetails, setTargetReleaseDetails] = useState(null);
  const [rollingBackId, setRollingBackId] = useState(null);

  const fetchAppDetail = async () => {
    try {
      const res = await fetch(`/api/apps/${slug}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setApp(await res.json());
      }
    } catch (err) {
      console.error('Failed to fetch app detail:', err);
    }
  };

  const fetchReleases = async () => {
    try {
      const res = await fetch(`/api/apps/${slug}/releases`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setReleases(await res.json());
      }
    } catch (err) {
      console.error('Failed to fetch releases:', err);
    }
  };

  const fetchConfig = async () => {
    try {
      const res = await fetch(`/api/apps/${slug}/config`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setConfigKeys(data.keys || []);
        setConfigVersion(data.configVersion || 1);
      }
    } catch (err) {
      console.error('Failed to fetch config:', err);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    await Promise.all([fetchAppDetail(), fetchReleases(), fetchConfig()]);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, [slug]);

  const handleTriggerRollback = (releaseId, details) => {
    setRollbackConfirmId(releaseId);
    setTargetReleaseDetails(details);
  };

  const handleRollback = async (releaseId) => {
    setRollingBackId(releaseId);
    try {
      const res = await fetch(`/api/apps/${slug}/releases/${releaseId}/rollback`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Rollback failed');
      }

      setRollbackConfirmId(null);
      if (onToast) onToast('Rollback completed! Healthy release now active.', 'success');
      await loadAll();
    } catch (err) {
      alert(`Rollback failed: ${err.message}`);
    } finally {
      setRollingBackId(null);
    }
  };

  if (loading && !app) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <RefreshCw className="w-8 h-8 animate-spin text-brand-500" />
          <span className="text-xs font-mono font-medium">Loading application '{slug}'...</span>
        </div>
      </div>
    );
  }

  if (!app) {
    return (
      <div className="min-h-screen bg-slate-950 p-8 flex flex-col items-center justify-center text-slate-300">
        <p className="text-sm text-slate-400 mb-4">Application '{slug}' could not be loaded.</p>
        <button
          onClick={onBack}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-medium"
        >
          Back to Applications
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Application Bar */}
      <header className="border-b border-slate-800/80 bg-slate-950/70 backdrop-blur-xl sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={onBack}
              className="p-2 hover:bg-slate-800/80 rounded-xl text-slate-400 hover:text-white transition-colors border border-transparent hover:border-slate-700/60"
              title="Back to all applications"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <h1 className="text-xl font-extrabold text-white tracking-tight font-mono">{app.slug}</h1>
              <StatusBadge status={app.deployStatus} />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={`https://${app.slug}.pushr.localhost`}
              target="_blank"
              rel="noreferrer"
              className="text-xs px-3.5 py-1.5 bg-slate-900/80 hover:bg-slate-800 text-slate-200 hover:text-white rounded-xl border border-slate-800 hover:border-brand-500/30 transition-all flex items-center gap-2 font-mono shadow-sm"
            >
              <span>{app.slug}.pushr.localhost</span>
              <ExternalLink className="w-3.5 h-3.5 text-brand-400" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-800/80 mb-8 overflow-x-auto pb-px">
          {/* Overview Tab */}
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'overview'
                ? 'border-brand-500 text-white shadow-sm'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Overview</span>
          </button>

          {/* Releases Tab */}
          <button
            onClick={() => setActiveTab('releases')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'releases'
                ? 'border-brand-500 text-white shadow-sm'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Releases</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 font-mono text-slate-300">
              {releases.length}
            </span>
          </button>

          {/* Live Logs Tab */}
          <button
            onClick={() => setActiveTab('logs')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'logs'
                ? 'border-brand-500 text-white shadow-sm'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="w-4 h-4" />
            <span>Live Logs</span>
          </button>

          {/* Environment Config Tab */}
          <button
            onClick={() => setActiveTab('config')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'config'
                ? 'border-brand-500 text-white shadow-sm'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Environment Config</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-300 border border-brand-500/25 font-mono">
              v{configVersion}
            </span>
          </button>

          {/* Metrics Tab */}
          <button
            onClick={() => setActiveTab('metrics')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'metrics'
                ? 'border-brand-500 text-white shadow-sm'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Telemetry</span>
          </button>
        </div>

        {/* Tab Views */}
        {activeTab === 'overview' && (
          <OverviewTab
            app={app}
            releases={releases}
            configVersion={configVersion}
            onToast={onToast}
          />
        )}

        {activeTab === 'releases' && (
          <ReleasesTab
            releases={releases}
            rollingBackId={rollingBackId}
            onTriggerRollback={handleTriggerRollback}
            onRefresh={loadAll}
            loading={loading}
          />
        )}

        {activeTab === 'logs' && (
          <LogsTab
            slug={slug}
            token={token}
            onToast={onToast}
          />
        )}

        {activeTab === 'config' && (
          <ConfigTab
            slug={slug}
            token={token}
            configKeys={configKeys}
            configVersion={configVersion}
            onRefresh={loadAll}
            onToast={onToast}
          />
        )}

        {activeTab === 'metrics' && (
          <MetricsTab
            app={app}
            slug={slug}
          />
        )}
      </main>

      {/* Rollback Confirmation Modal */}
      <RollbackModal
        isOpen={Boolean(rollbackConfirmId)}
        releaseId={rollbackConfirmId}
        releaseDetails={targetReleaseDetails}
        onClose={() => setRollbackConfirmId(null)}
        onConfirm={handleRollback}
        loading={Boolean(rollingBackId)}
      />
    </div>
  );
}
