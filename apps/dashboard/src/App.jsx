import React, { useState, useEffect } from 'react';
import {
  Layers,
  Plus,
  RefreshCw,
  Server,
  AlertCircle,
  ExternalLink,
  Shield,
  Terminal,
  Activity,
  Sparkles,
  Search,
  Filter
} from 'lucide-react';
import Navbar from './components/Navbar';
import AppCard from './components/AppCard';
import CreateAppModal from './components/CreateAppModal';
import AppDetailView from './components/AppDetailView';
import Toast from './components/Toast';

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
  const [searchQuery, setSearchQuery] = useState('');

  // App Creation Modal
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Toast notifications
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  // Verify auth session on load or token change
  useEffect(() => {
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    const checkMe = async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/auth/me', {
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
      const res = await fetch('/api/apps', {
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
      const res = await fetch(endpoint, {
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
      showToast(authMode === 'login' ? 'Signed in successfully!' : 'Account created and signed in!', 'success');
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
    showToast('Signed out of control plane', 'info');
  };

  const handleAppCreated = (slug) => {
    loadApps();
    setSelectedAppSlug(slug);
  };

  // Initial loading screen
  if (loading) {
    return (
      <div className="min-h-screen bg-[#080d16] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-slate-400">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-brand-500/25 ring-1 ring-white/10 animate-pulse">
            <Layers className="w-6 h-6 text-white" />
          </div>
          <div className="flex items-center gap-2 text-xs font-mono font-medium text-slate-300">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-400" />
            <span>Connecting to Pushr Control Plane...</span>
          </div>
        </div>
      </div>
    );
  }

  // Auth Screen (Login / Register)
  if (!user) {
    return (
      <div className="min-h-screen bg-[#080d16] flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
        {/* Subtle background ambient glow */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-gradient-to-tr from-brand-600/15 via-violet-600/10 to-indigo-600/5 blur-3xl pointer-events-none rounded-full"></div>

        <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
          <div className="flex justify-center items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-brand-600 via-violet-600 to-indigo-500 flex items-center justify-center shadow-xl shadow-brand-500/30 ring-1 ring-white/10">
              <Layers className="w-6 h-6 text-white" />
            </div>
            <span className="text-3xl font-extrabold tracking-tight text-white font-mono">Pushr</span>
          </div>
          <h2 className="mt-6 text-center text-xl font-bold tracking-tight text-white">
            {authMode === 'login' ? 'Sign in to your control plane' : 'Create developer account'}
          </h2>
          <p className="mt-1 text-center text-xs text-slate-400">
            Developer-first PaaS running on Kubernetes
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10 px-4">
          <div className="glass-panel py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-800/80">
            {authError && (
              <div className="mb-6 p-3 bg-rose-950/60 border border-rose-800/80 rounded-xl flex items-center gap-3 text-rose-300 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{authError}</span>
              </div>
            )}

            <form className="space-y-4" onSubmit={handleAuthSubmit}>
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
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-600 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/50 focus:border-brand-500 transition-all"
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
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-600 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/50 focus:border-brand-500 transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 px-4 bg-gradient-to-r from-brand-600 via-violet-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-brand-500/25 transition-all duration-150 flex items-center justify-center gap-2 disabled:opacity-50 mt-2"
              >
                {authLoading && <RefreshCw className="w-4 h-4 animate-spin" />}
                <span>{authMode === 'login' ? 'Sign In' : 'Create Account'}</span>
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-slate-800/80 text-center text-xs text-slate-400">
              {authMode === 'login' ? (
                <span>
                  Don't have an account?{' '}
                  <button
                    onClick={() => { setAuthMode('register'); setAuthError(''); }}
                    className="text-brand-400 hover:text-brand-300 font-medium ml-1 underline decoration-brand-500/30 transition-colors"
                  >
                    Register here
                  </button>
                </span>
              ) : (
                <span>
                  Already registered?{' '}
                  <button
                    onClick={() => { setAuthMode('login'); setAuthError(''); }}
                    className="text-brand-400 hover:text-brand-300 font-medium ml-1 underline decoration-brand-500/30 transition-colors"
                  >
                    Sign in here
                  </button>
                </span>
              )}
            </div>
          </div>
        </div>

        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}
      </div>
    );
  }

  // App Detail View
  if (selectedAppSlug) {
    return (
      <>
        <AppDetailView
          slug={selectedAppSlug}
          token={token}
          onBack={() => { setSelectedAppSlug(null); loadApps(); }}
          onToast={showToast}
        />
        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}
      </>
    );
  }

  const filteredApps = searchQuery
    ? apps.filter((a) => a.slug.toLowerCase().includes(searchQuery.toLowerCase()))
    : apps;

  // Main Applications Overview Dashboard
  return (
    <div className="min-h-screen bg-[#080d16] text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <Navbar user={user} onLogout={handleLogout} />

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-2xl font-extrabold tracking-tight text-white">Applications</h1>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-mono">
                {apps.length}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Manage your services, trigger rollbacks, and view live Kubernetes pod logs.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Search Box */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search apps..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-500 w-44 sm:w-56"
              />
            </div>

            {/* Refresh Button */}
            <button
              onClick={loadApps}
              className="p-2.5 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white rounded-xl text-xs transition-colors shadow-sm"
              title="Refresh application list"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* Create App Button */}
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2.5 bg-gradient-to-r from-brand-600 via-violet-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-brand-500/25 transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Create App</span>
            </button>
          </div>
        </div>

        {/* Applications Grid or Empty State */}
        {apps.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-brand-400 mb-4 shadow-inner">
              <Server className="w-7 h-7 text-brand-400" />
            </div>
            <h3 className="text-base font-bold text-white mb-1">No applications yet</h3>
            <p className="text-xs text-slate-400 max-w-sm mb-6 leading-relaxed">
              Create an application to receive a bare Git remote endpoint and push code directly to deploy.
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-5 py-2.5 bg-gradient-to-r from-brand-600 to-violet-600 hover:from-brand-500 hover:to-violet-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-brand-500/25 transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Create First App</span>
            </button>
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs font-mono">
            No applications matching "{searchQuery}"
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredApps.map((app) => (
              <AppCard
                key={app._id}
                app={app}
                onSelect={() => setSelectedAppSlug(app.slug)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Create Application Modal */}
      <CreateAppModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={handleAppCreated}
        token={token}
        onToast={showToast}
      />

      {/* Toast Notification Container */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
