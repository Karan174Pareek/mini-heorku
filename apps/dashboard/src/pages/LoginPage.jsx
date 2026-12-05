import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Layers, AlertCircle, RefreshCw, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function LoginPage({ onToast }) {
  const { isAuthenticated, authenticate } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState(() => (location.pathname === '/register' ? 'register' : 'login'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(location.pathname === '/register' ? 'register' : 'login');
  }, [location.pathname]);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/apps', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await authenticate(mode, email, password);
      setPassword('');
      onToast?.(mode === 'login' ? 'Authenticated session started' : 'Account created and authenticated', 'success');
      navigate('/apps', { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="h-12 px-4 sm:px-6 border-b border-hairline bg-surface flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-sm bg-inset border border-hairline-strong flex items-center justify-center">
            <Layers className="w-3.5 h-3.5 text-accent" />
          </div>
          <span className="font-mono text-sm font-semibold">pushr</span>
          <span className="text-[11px] font-mono text-ink-muted ml-1">control plane</span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          className="p-1.5 rounded bg-inset border border-hairline hover:border-hairline-strong text-ink-secondary hover:text-ink cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-3xl grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Left Technical Specification */}
          <div className="md:col-span-5 space-y-4 pt-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                Kubernetes PaaS · k3d-pushr
              </p>
              <h1 className="text-lg font-semibold text-ink mt-1">
                Pushr Operations Console
              </h1>
              <p className="text-xs text-ink-secondary mt-1.5 leading-relaxed">
                Manage application namespaces, monitor Kaniko/Paketo builds, stream pod logs, and inspect release history.
              </p>
            </div>

            <div className="panel-surface rounded-md divide-y divide-hairline text-xs font-mono">
              <div className="px-3 py-2 flex items-center justify-between">
                <span className="text-ink-muted">Git Remote</span>
                <span className="text-ink-secondary">git.pushr.localhost</span>
              </div>
              <div className="px-3 py-2 flex items-center justify-between">
                <span className="text-ink-muted">App Ingress</span>
                <span className="text-ink-secondary">*.pushr.localhost</span>
              </div>
              <div className="px-3 py-2 flex items-center justify-between">
                <span className="text-ink-muted">Isolation</span>
                <span className="text-ink-secondary">apps-&lt;slug&gt; / non-root</span>
              </div>
            </div>
          </div>

          {/* Right Auth Form */}
          <div className="md:col-span-7 panel-surface rounded-md p-6">
            <div className="mb-5">
              <h2 className="text-sm font-semibold text-ink">
                {mode === 'login' ? 'Sign in' : 'Register account'}
              </h2>
              <p className="text-xs text-ink-secondary mt-0.5">
                {mode === 'login'
                  ? 'Enter operator credentials to obtain a session JWT.'
                  : 'Create an isolated tenant account.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 p-2.5 bg-sem-error/10 border border-sem-error/35 rounded text-xs font-mono text-sem-error flex items-center gap-2"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div>
                <label htmlFor="auth-email" className="block text-[11px] font-semibold uppercase tracking-wider text-ink-secondary mb-1.5">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@pushr.local"
                  className="w-full px-3 py-2 bg-inset border border-hairline rounded text-xs font-mono text-ink placeholder-ink-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-[11px] font-semibold uppercase tracking-wider text-ink-secondary mb-1.5">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 bg-inset border border-hairline rounded text-xs font-mono text-ink placeholder-ink-muted focus:outline-none focus:border-accent"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2 px-4 bg-accent hover:bg-accent-hover text-accent-fg font-semibold text-xs rounded transition-colors duration-150 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-hairline text-xs text-ink-secondary">
              {mode === 'login' ? (
                <span>
                  Need an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError('');
                      navigate('/register');
                    }}
                    className="text-accent hover:underline font-medium cursor-pointer"
                  >
                    Register here
                  </button>
                </span>
              ) : (
                <span>
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                      navigate('/login');
                    }}
                    className="text-accent hover:underline font-medium cursor-pointer"
                  >
                    Sign in here
                  </button>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
