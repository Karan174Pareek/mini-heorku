import React, { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Layers,
  Server,
  Plus,
  Command,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import CommandPalette from './CommandPalette';

export default function AppShell({ breadcrumbs = [], apps = [], children }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSignOut = () => {
    logout();
    navigate('/login');
  };

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
      isActive
        ? 'bg-accent-subtle text-accent border border-accent/30'
        : 'text-ink-secondary hover:text-ink hover:bg-elevated border border-transparent'
    }`;

  const railContent = (
    <div className="flex flex-col h-full justify-between p-3 bg-surface border-r border-hairline">
      <div className="space-y-5">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-1.5 pt-1">
          <Link to="/apps" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 text-ink">
            <div className="w-6 h-6 rounded-sm bg-inset border border-hairline-strong flex items-center justify-center">
              <Layers className="w-3.5 h-3.5 text-accent" />
            </div>
            <span className="font-mono text-sm font-semibold tracking-tight">pushr</span>
          </Link>
          <span className="text-[10px] font-mono text-ink-muted border border-hairline bg-inset px-1.5 py-0.5 rounded-sm">
            k3d
          </span>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary navigation" className="space-y-1">
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Control Plane
          </div>
          <NavLink to="/apps" end className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <Server className="w-3.5 h-3.5 shrink-0" />
            <span>Applications</span>
          </NavLink>
          <NavLink to="/apps/new" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Create App</span>
          </NavLink>
        </nav>

        {/* Active Apps Quick Jump */}
        {apps.length > 0 && (
          <div className="space-y-1">
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Services ({apps.length})
            </div>
            <div className="space-y-0.5 max-h-60 overflow-y-auto">
              {apps.slice(0, 12).map((app) => (
                <NavLink
                  key={app._id || app.slug}
                  to={`/apps/${app.slug}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className={navLinkClass}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      app.deployStatus === 'deployed'
                        ? 'bg-sem-success'
                        : app.deployStatus === 'failed'
                        ? 'bg-sem-error'
                        : app.deployStatus === 'deploying'
                        ? 'bg-sem-warn'
                        : 'bg-ink-muted'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-mono truncate">{app.slug}</span>
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Operator Footer */}
      <div className="pt-3 border-t border-hairline space-y-2">
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="w-full px-2.5 py-1.5 rounded bg-inset border border-hairline hover:border-hairline-strong text-xs text-ink-secondary hover:text-ink flex items-center justify-between transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Command className="w-3.5 h-3.5" />
            <span>Quick Jump</span>
          </span>
          <kbd className="text-[10px] font-mono text-ink-muted">Ctrl+K</kbd>
        </button>

        {user && (
          <div className="px-2.5 py-2 rounded bg-inset border border-hairline space-y-2">
            <div className="text-[11px] font-mono text-ink-secondary truncate" title={user.email}>
              {user.email}
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                className="px-2 py-1 rounded bg-surface border border-hairline hover:border-hairline-strong text-[11px] text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
                <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-2 py-1 rounded bg-surface border border-hairline hover:border-sem-error/50 text-[11px] text-ink-secondary hover:text-sem-error inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Desktop Left Rail */}
      <aside className="hidden lg:block w-56 shrink-0 sticky top-0 h-screen">
        {railContent}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="w-64 max-w-[80vw] h-full relative z-10">{railContent}</div>
          <div className="flex-1 bg-black/65" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Breadcrumb Bar */}
        <header className="h-12 border-b border-hairline bg-surface sticky top-0 z-20 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-1.5 rounded bg-inset border border-hairline text-ink-secondary hover:text-ink cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
              <Link to="/apps" className="text-ink-muted hover:text-ink font-mono transition-colors shrink-0">
                pushr
              </Link>
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.label + idx}>
                  <ChevronRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                  {crumb.to ? (
                    <Link to={crumb.to} className="text-ink-secondary hover:text-ink font-mono truncate transition-colors">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="text-ink font-mono font-medium truncate">{crumb.label}</span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded bg-inset border border-hairline hover:border-hairline-strong text-[11px] font-mono text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              <span>Search / Jump</span>
              <kbd className="text-[10px] text-ink-muted">Ctrl+K</kbd>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="p-1.5 rounded bg-inset border border-hairline hover:border-hairline-strong text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-6 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} apps={apps} />
    </div>
  );
}
