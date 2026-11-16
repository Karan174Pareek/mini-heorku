import React, { useState, useEffect, useRef } from 'react';
import {
  Layers,
  Terminal,
  Settings,
  History,
  RotateCcw,
  ExternalLink,
  Copy,
  Check,
  Plus,
  Trash2,
  LogOut,
  RefreshCw,
  Server,
  Activity,
  AlertCircle,
  Eye,
  EyeOff,
  Code2,
  ChevronRight,
  Shield,
  ArrowLeft
} from 'lucide-react';

const API_BASE = ''; // proxied via vite to http://127.0.0.1:3000

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('pushr_token') || '');
  const [user, setUser] = useState(null);
  const [apps, setApps] = useState([]);
  const [selectedAppSlug, setSelectedAppSlug] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // App Creation Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newAppSlug, setNewAppSlug] = useState('');
  const [createLoading, setCreateLoading] = useState(false);
  const [createdAppInfo, setCreatedAppInfo] = useState(null);
  const [copiedField, setCopiedField] = useState(null);

  // Check auth on token change
  useEffect(() => {
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    const checkMe = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          loadApps();
        } else {
          setToken('');
          localStorage.removeItem('pushr_token');
        }
      } catch (err) {
        console.error('Failed to verify token:', err);
      } finally {
        setLoading(false);
      }
    };

    checkMe();
  }, [token]);

  const loadApps = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/apps`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setApps(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to load apps:', err);
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);

    const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
    try {
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authEmail, password: authPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      setToken(data.token);
      localStorage.setItem('pushr_token', data.token);
      setUser(data.user);
      setAuthPassword('');
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setToken('');
    localStorage.removeItem('pushr_token');
    setUser(null);
    setSelectedAppSlug(null);
  };

  const handleCreateApp = async (e) => {
    e.preventDefault();
    if (!newAppSlug.trim()) return;

    setCreateLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/apps`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ slug: newAppSlug.trim().toLowerCase() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create app');
      }

      setCreatedAppInfo(data);
      loadApps();
    } catch (err) {
      alert(`Error creating app: ${err.message}`);
    } finally {
      setCreateLoading(false);
    }
  };

  const copyToClipboard = (text, field) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-slate-400">
          <RefreshCw className="w-8 h-8 animate-spin text-brand-500" />
          <span className="text-sm font-medium tracking-wide">Connecting to Pushr Control Plane...</span>
        </div>
      </div>
    );
  }

  // Auth Screen
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="flex justify-center items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-brand-500/20">
              <Layers className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-bold tracking-tight text-white">Pushr</span>
          </div>
          <h2 className="mt-6 text-center text-xl font-semibold tracking-tight text-slate-300">
            {authMode === 'login' ? 'Sign in to your control plane' : 'Create developer account'}
          </h2>
          <p className="mt-1 text-center text-xs text-slate-500">
            Developer-first PaaS running on Kubernetes
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-slate-900/80 backdrop-blur-sm py-8 px-6 shadow-2xl rounded-2xl border border-slate-800 sm:px-10">
            {authError && (
              <div className="mb-6 p-3 bg-red-950/60 border border-red-800/80 rounded-lg flex items-center gap-3 text-red-300 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{authError}</span>
              </div>
            )}

            <form className="space-y-5" onSubmit={handleAuthSubmit}>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Email address
                </label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="developer@pushr.local"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder-slate-600 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50 focus:border-brand-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder-slate-600 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50 focus:border-brand-500 transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 px-4 bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white font-medium text-sm rounded-lg shadow-lg shadow-brand-500/25 transition-all duration-150 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {authLoading && <RefreshCw className="w-4 h-4 animate-spin" />}
                {authMode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-slate-800/80 text-center text-xs text-slate-400">
              {authMode === 'login' ? (
                <span>
                  Don't have an account?{' '}
                  <button
                    onClick={() => { setAuthMode('register'); setAuthError(''); }}
                    className="text-brand-400 hover:text-brand-300 font-medium ml-1 underline decoration-brand-500/30"
                  >
                    Register here
                  </button>
                </span>
              ) : (
                <span>
                  Already registered?{' '}
                  <button
                    onClick={() => { setAuthMode('login'); setAuthError(''); }}
                    className="text-brand-400 hover:text-brand-300 font-medium ml-1 underline decoration-brand-500/30"
                  >
                    Sign in here
                  </button>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // App Detail View
  if (selectedAppSlug) {
    return (
      <AppDetailView
        slug={selectedAppSlug}
        token={token}
        onBack={() => { setSelectedAppSlug(null); loadApps(); }}
      />
    );
  }

  // Main Dashboard Overview
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navigation Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/50 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-500 to-indigo-600 flex items-center justify-center shadow-md shadow-brand-500/20">
              <Layers className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-lg tracking-tight text-white">Pushr</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-400 border border-brand-500/20 font-mono">
              k3d
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 bg-slate-950/60 px-3 py-1.5 rounded-lg border border-slate-800">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>{user.email}</span>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 rounded-lg transition-colors text-xs flex items-center gap-1.5"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Title & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Applications</h1>
            <p className="text-sm text-slate-400 mt-1">
              Manage your services, trigger rollbacks, and view live Kubernetes pod logs.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={loadApps}
              className="p-2.5 bg-slate-900 border border-slate-800 hover:bg-slate-800/80 rounded-xl text-slate-300 text-sm transition-colors flex items-center gap-2"
              title="Refresh apps"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setShowCreateModal(true);
                setCreatedAppInfo(null);
                setNewAppSlug('');
              }}
              className="px-4 py-2.5 bg-brand-600 hover:bg-brand-500 text-white text-sm font-medium rounded-xl shadow-lg shadow-brand-600/20 transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Create App</span>
            </button>
          </div>
        </div>

        {/* Apps Grid or Empty State */}
        {apps.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-slate-800/60 flex items-center justify-center text-slate-400 mb-4">
              <Server className="w-7 h-7 text-slate-500" />
            </div>
            <h3 className="text-base font-semibold text-white">No applications yet</h3>
            <p className="text-sm text-slate-400 max-w-sm mt-1 mb-6">
              Create an application to receive a Git remote endpoint and start pushing code to deploy.
            </p>
            <button
              onClick={() => {
                setShowCreateModal(true);
                setCreatedAppInfo(null);
                setNewAppSlug('');
              }}
              className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Create First App</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {apps.map((app) => (
              <div
                key={app._id}
                onClick={() => setSelectedAppSlug(app.slug)}
                className="group cursor-pointer bg-slate-900/70 hover:bg-slate-900/90 border border-slate-800 hover:border-brand-500/40 rounded-2xl p-5 shadow-lg transition-all duration-200 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <h3 className="text-base font-bold text-white group-hover:text-brand-300 transition-colors tracking-tight">
                      {app.slug}
                    </h3>
                    <StatusBadge status={app.deployStatus} />
                  </div>

                  <p className="text-xs text-slate-400 font-mono flex items-center gap-1.5 mb-4 truncate">
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                    https://{app.slug}.pushr.localhost
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-950/60 p-3 rounded-xl border border-slate-800/80 mb-4">
                    <div>
                      <span className="text-slate-500 block">Config</span>
                      <span className="font-semibold text-slate-200 font-mono">v{app.currentConfigVersion || 1}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Commit</span>
                      <span className="font-semibold text-slate-200 font-mono">
                        {app.currentRelease?.shortSha || 'n/a'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-400">
                  <span>Created {new Date(app.createdAt).toLocaleDateString()}</span>
                  <div className="flex items-center gap-1 text-brand-400 group-hover:translate-x-1 transition-transform">
                    <span>Manage</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Create App Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">Create New Application</h3>
            <p className="text-xs text-slate-400 mb-6">
              Enter a unique lowercase name. Pushr will provision an isolated namespace and bare Git repository.
            </p>

            {!createdAppInfo ? (
              <form onSubmit={handleCreateApp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    App Slug
                  </label>
                  <input
                    type="text"
                    required
                    pattern="^[a-z0-9-]+$"
                    value={newAppSlug}
                    onChange={(e) => setNewAppSlug(e.target.value.toLowerCase())}
                    placeholder="my-awesome-service"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder-slate-600 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/50 focus:border-brand-500"
                  />
                  <span className="text-[11px] text-slate-500 mt-1 block">
                    Only lowercase letters, numbers, and hyphens.
                  </span>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createLoading}
                    className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white text-sm font-medium rounded-lg shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                  >
                    {createLoading && <RefreshCw className="w-4 h-4 animate-spin" />}
                    <span>Create Application</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="p-3 bg-emerald-950/40 border border-emerald-800/60 rounded-xl text-emerald-300 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>Application '{createdAppInfo.slug}' created and ready for deployment!</span>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-slate-400 block font-semibold mb-1">Git Remote URL:</span>
                    <div className="flex items-center gap-2 bg-slate-950 p-2.5 rounded-lg border border-slate-800 font-mono text-slate-300">
                      <span className="truncate flex-1">{createdAppInfo.gitUrl}</span>
                      <button
                        onClick={() => copyToClipboard(createdAppInfo.gitUrl, 'gitUrl')}
                        className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white"
                      >
                        {copiedField === 'gitUrl' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-slate-400 block font-semibold mb-1">Push Token (Password):</span>
                    <div className="flex items-center gap-2 bg-slate-950 p-2.5 rounded-lg border border-slate-800 font-mono text-amber-400">
                      <span className="truncate flex-1">{createdAppInfo.pushToken}</span>
                      <button
                        onClick={() => copyToClipboard(createdAppInfo.pushToken, 'pushToken')}
                        className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white"
                      >
                        {copiedField === 'pushToken' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <span className="text-[11px] text-amber-500/80 mt-1 block">
                      Save this token! It is stored securely hashed and will not be displayed again.
                    </span>
                  </div>
                </div>

                <div className="pt-4 flex justify-end">
                  <button
                    onClick={() => {
                      setShowCreateModal(false);
                      setSelectedAppSlug(createdAppInfo.slug);
                    }}
                    className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white text-sm font-medium rounded-lg transition-colors"
                  >
                    Open Application View
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// App Detail View Component
// -------------------------------------------------------------

function AppDetailView({ slug, token, onBack }) {
  const [app, setApp] = useState(null);
  const [activeTab, setActiveTab] = useState('releases'); // 'releases' | 'logs' | 'config'
  const [releases, setReleases] = useState([]);
  const [configKeys, setConfigKeys] = useState([]);
  const [configVersion, setConfigVersion] = useState(1);
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');
  const [logs, setLogs] = useState([]);
  const [rollingBackId, setRollingBackId] = useState(null);
  const [rollbackConfirmId, setRollbackConfirmId] = useState(null);
  const logContainerRef = useRef(null);
  const sseRef = useRef(null);

  const fetchAppDetail = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/apps/${slug}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setApp(await res.json());
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchReleases = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/apps/${slug}/releases`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setReleases(await res.json());
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchConfig = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/apps/${slug}/config`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setConfigKeys(data.keys || []);
        setConfigVersion(data.configVersion || 1);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchAppDetail();
    fetchReleases();
    fetchConfig();
  }, [slug]);

  // Handle Live SSE Logs
  useEffect(() => {
    if (activeTab !== 'logs') {
      if (sseRef.current) {
        sseRef.current.close();
        sseRef.current = null;
      }
      return;
    }

    setLogs([`[Client] Establishing live stream connection to /api/apps/${slug}/logs...`]);

    const es = new EventSource(`${API_BASE}/api/apps/${slug}/logs?tail=80`);
    sseRef.current = es;

    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.log) {
          setLogs((prev) => [...prev, parsed.log]);
        }
      } catch (_) {
        setLogs((prev) => [...prev, event.data]);
      }
    };

    es.onerror = () => {
      setLogs((prev) => [...prev, '[Pushr Logs] Connection closed or reconnecting...']);
    };

    return () => {
      es.close();
    };
  }, [activeTab, slug]);

  // Auto-scroll logs
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  const handleRollback = async (releaseId) => {
    setRollingBackId(releaseId);
    setRollbackConfirmId(null);
    try {
      const res = await fetch(`${API_BASE}/api/apps/${slug}/releases/${releaseId}/rollback`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Rollback failed');
      }
      alert(`Rollback complete! Healthy release active.`);
      fetchAppDetail();
      fetchReleases();
      fetchConfig();
    } catch (err) {
      alert(`Rollback failed: ${err.message}`);
    } finally {
      setRollingBackId(null);
    }
  };

  const handleSetConfig = async (e) => {
    e.preventDefault();
    if (!newKey.trim() || !newVal.trim()) return;

    try {
      const res = await fetch(`${API_BASE}/api/apps/${slug}/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ envVars: { [newKey.trim()]: newVal.trim() } }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to update config');
      }
      setNewKey('');
      setNewVal('');
      fetchConfig();
      fetchReleases();
      fetchAppDetail();
    } catch (err) {
      alert(`Error setting config: ${err.message}`);
    }
  };

  const handleDeleteConfigKey = async (key) => {
    if (!confirm(`Delete environment variable '${key}'? This will trigger a rolling restart.`)) return;

    try {
      const res = await fetch(`${API_BASE}/api/apps/${slug}/config/${key}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete config key');
      }
      fetchConfig();
      fetchReleases();
      fetchAppDetail();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  if (!app) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Header */}
      <header className="border-b border-slate-800 bg-slate-900/60 sticky top-0 z-20 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={onBack}
              className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
              title="Back to Apps"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-white tracking-tight">{app.slug}</h1>
              <StatusBadge status={app.deployStatus} />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={`https://${app.slug}.pushr.localhost`}
              target="_blank"
              rel="noreferrer"
              className="text-xs px-3 py-1.5 bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg border border-slate-700/80 transition-colors flex items-center gap-1.5 font-mono"
            >
              <span>{app.slug}.pushr.localhost</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Detail Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-800 mb-8">
          <button
            onClick={() => setActiveTab('releases')}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'releases'
                ? 'border-brand-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-300'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Releases</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
              {releases.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('logs')}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'logs'
                ? 'border-brand-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-300'
            }`}
          >
            <Terminal className="w-4 h-4" />
            <span>Live Logs (SSE)</span>
          </button>

          <button
            onClick={() => setActiveTab('config')}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'config'
                ? 'border-brand-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-300'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Environment Config</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-mono">
              v{configVersion}
            </span>
          </button>
        </div>

        {/* Tab 1: Releases */}
        {activeTab === 'releases' && (
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">Release History</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Rollback to any previous successful release with zero downtime and no rebuild.
                </p>
              </div>
              <button
                onClick={fetchReleases}
                className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-lg text-xs flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Release ID</th>
                    <th className="py-3 px-4">Commit</th>
                    <th className="py-3 px-4">Lifecycle</th>
                    <th className="py-3 px-4">Deploy Status</th>
                    <th className="py-3 px-4">Config</th>
                    <th className="py-3 px-4">Strategy</th>
                    <th className="py-3 px-4">Created</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono text-slate-300">
                  {releases.map((rel) => {
                    const isCurrent = rel.lifecycle === 'current';
                    const isFailed = rel.lifecycle === 'failed' || rel.deployStatus === 'failed';
                    return (
                      <tr key={rel._id} className={isCurrent ? 'bg-brand-950/20' : 'hover:bg-slate-800/30'}>
                        <td className="py-3 px-4 text-slate-400 truncate max-w-[140px]" title={rel._id}>
                          {rel._id}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-200">
                          {rel.shortSha || rel.commitSha?.substring(0, 7) || 'n/a'}
                        </td>
                        <td className="py-3 px-4">
                          <LifecycleBadge lifecycle={rel.lifecycle} />
                        </td>
                        <td className="py-3 px-4 text-slate-300">
                          {rel.deployStatus}
                        </td>
                        <td className="py-3 px-4 text-slate-400">
                          v{rel.configVersion || 1}
                        </td>
                        <td className="py-3 px-4 text-slate-400">
                          {rel.strategy || 'buildpack'}
                        </td>
                        <td className="py-3 px-4 text-slate-500 font-sans">
                          {new Date(rel.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {isCurrent ? (
                            <span className="text-[11px] font-sans text-emerald-400 font-semibold px-2 py-1 rounded bg-emerald-950/40 border border-emerald-800/50">
                              Active
                            </span>
                          ) : (
                            <button
                              disabled={isFailed || rollingBackId === rel._id}
                              onClick={() => setRollbackConfirmId(rel._id)}
                              className="px-2.5 py-1 text-[11px] font-sans bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-slate-800 text-slate-200 rounded-md transition-colors flex items-center gap-1.5 ml-auto"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Rollback</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Live SSE Logs */}
        {activeTab === 'logs' && (
          <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col h-[580px]">
            <div className="p-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-slate-300 font-mono">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>kubectl logs -f -n apps-{slug} -l app={slug}</span>
              </div>
              <button
                onClick={() => setLogs([])}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-xs transition-colors"
              >
                Clear Log
              </button>
            </div>
            <div
              ref={logContainerRef}
              className="flex-1 p-4 overflow-y-auto font-mono text-xs leading-relaxed space-y-1 text-slate-300"
            >
              {logs.length === 0 ? (
                <div className="text-slate-600 italic">Waiting for container log output...</div>
              ) : (
                logs.map((line, idx) => (
                  <div key={idx} className="whitespace-pre-wrap break-all hover:bg-slate-900/40 px-1 rounded">
                    {line}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Environment Config */}
        {activeTab === 'config' && (
          <div className="space-y-6">
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <h3 className="text-sm font-bold text-white mb-1">Add or Update Environment Variable</h3>
              <p className="text-xs text-slate-400 mb-4">
                Config changes increment version (<code className="font-mono text-brand-300">v{configVersion + 1}</code>) and perform a rolling restart with zero downtime.
              </p>

              <form onSubmit={handleSetConfig} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  placeholder="KEY (e.g. DATABASE_URL)"
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value.toUpperCase())}
                  className="flex-1 px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-500"
                />
                <input
                  type="password"
                  required
                  placeholder="VALUE"
                  value={newVal}
                  onChange={(e) => setNewVal(e.target.value)}
                  className="flex-1 px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Set Key</span>
                </button>
              </form>
            </div>

            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Configured Keys in Secret <code className="font-mono text-brand-400">{slug}-env-v{configVersion}</code>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Values are encrypted at rest and masked in compliance with Pushr secret hygiene rules.
                  </p>
                </div>
              </div>

              {configKeys.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 italic">
                  No custom environment variables set. App runs with default container environment.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/60">
                  {configKeys.map((key) => (
                    <div key={key} className="p-4 flex items-center justify-between text-xs font-mono">
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-200">{key}</span>
                        <span className="text-slate-500 bg-slate-950 px-2 py-0.5 rounded border border-slate-800 text-[10px]">
                          •••••••••••• (masked)
                        </span>
                      </div>
                      <button
                        onClick={() => handleDeleteConfigKey(key)}
                        className="p-1.5 hover:bg-red-950/60 text-slate-400 hover:text-red-400 rounded transition-colors"
                        title="Delete key"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Rollback Confirm Modal */}
      {rollbackConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-2">Confirm Rollback</h3>
            <p className="text-xs text-slate-300 mb-6 leading-relaxed">
              Are you sure you want to rollback to release <code className="font-mono text-brand-400">{rollbackConfirmId}</code>?
              This will redeploy the stored Docker image and restore the matching environment configuration with zero rebuild.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => setRollbackConfirmId(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleRollback(rollbackConfirmId)}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Confirm & Rollback</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }) {
  switch (status) {
    case 'deployed':
      return (
        <span className="px-2.5 py-1 text-[11px] font-semibold rounded-full bg-emerald-950/60 text-emerald-400 border border-emerald-800/80 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
          <span>Deployed</span>
        </span>
      );
    case 'deploying':
      return (
        <span className="px-2.5 py-1 text-[11px] font-semibold rounded-full bg-amber-950/60 text-amber-400 border border-amber-800/80 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping"></span>
          <span>Deploying</span>
        </span>
      );
    case 'failed':
      return (
        <span className="px-2.5 py-1 text-[11px] font-semibold rounded-full bg-red-950/60 text-red-400 border border-red-800/80 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-red-400"></span>
          <span>Failed</span>
        </span>
      );
    default:
      return (
        <span className="px-2.5 py-1 text-[11px] font-semibold rounded-full bg-slate-800 text-slate-400 border border-slate-700 flex items-center gap-1.5">
          <span>Pending</span>
        </span>
      );
  }
}

function LifecycleBadge({ lifecycle }) {
  switch (lifecycle) {
    case 'current':
      return (
        <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-emerald-950 text-emerald-400 border border-emerald-800">
          Current
        </span>
      );
    case 'superseded':
      return (
        <span className="px-2 py-0.5 text-[10px] font-medium uppercase rounded bg-slate-800 text-slate-400">
          Superseded
        </span>
      );
    case 'failed':
      return (
        <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-red-950 text-red-400 border border-red-800">
          Failed
        </span>
      );
    default:
      return (
        <span className="px-2 py-0.5 text-[10px] uppercase rounded bg-slate-800 text-slate-400">
          {lifecycle || 'Pending'}
        </span>
      );
  }
}
