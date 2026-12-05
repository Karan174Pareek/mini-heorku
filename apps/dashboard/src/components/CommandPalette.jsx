import React, { useState, useEffect, useMemo } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Sun, Moon, Box, ArrowRight, LogOut } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export default function CommandPalette({ open, onOpenChange, apps = [] }) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { logout } = useAuth();

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const items = useMemo(() => {
    const actions = [
      {
        id: 'nav:apps',
        label: 'Go to Applications',
        meta: '/apps',
        icon: Box,
        run: () => navigate('/apps'),
      },
      {
        id: 'nav:new',
        label: 'Create New Application',
        meta: '/apps/new',
        icon: Plus,
        run: () => navigate('/apps/new'),
      },
      {
        id: 'act:theme',
        label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`,
        meta: 'appearance',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => toggleTheme(),
      },
      {
        id: 'act:logout',
        label: 'Sign out of session',
        meta: 'auth',
        icon: LogOut,
        run: () => {
          logout();
          navigate('/login');
        },
      },
    ];

    const appEntries = apps.map((app) => ({
      id: `app:${app.slug}`,
      label: app.slug,
      meta: `${app.deployStatus || 'pending'} · https://${app.slug}.pushr.localhost`,
      icon: ArrowRight,
      run: () => navigate(`/apps/${app.slug}`),
    }));

    const all = [...appEntries, ...actions];
    if (!query.trim()) return all;
    const q = query.trim().toLowerCase();
    return all.filter((item) => item.label.toLowerCase().includes(q) || item.meta.toLowerCase().includes(q));
  }, [apps, query, theme, navigate, toggleTheme, logout]);

  const executeItem = (item) => {
    if (!item) return;
    onOpenChange(false);
    item.run();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      executeItem(items[selectedIndex]);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65" />
        <Dialog.Content
          aria-label="Command palette"
          onKeyDown={handleKeyDown}
          className="fixed left-1/2 top-24 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-lg bg-surface border border-hairline-strong rounded-md overflow-hidden focus:outline-none"
        >
          <Dialog.Title className="sr-only">Command Palette</Dialog.Title>
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-hairline bg-inset">
            <Search className="w-4 h-4 text-ink-muted shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIndex(0);
              }}
              placeholder="Jump to app or run action..."
              className="w-full bg-transparent text-xs font-mono text-ink placeholder-ink-muted focus:outline-none"
            />
            <kbd className="text-[10px] font-mono text-ink-muted border border-hairline px-1.5 py-0.5 rounded-sm">
              ESC
            </kbd>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-hairline">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-ink-muted font-mono">
                No matching apps or commands.
              </div>
            ) : (
              items.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === selectedIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => executeItem(item)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 text-xs transition-colors cursor-pointer ${
                      active ? 'bg-elevated text-ink' : 'text-ink-secondary hover:bg-elevated/60'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-accent' : 'text-ink-muted'}`} />
                      <span className="font-mono truncate">{item.label}</span>
                    </span>
                    <span className="text-[11px] font-mono text-ink-muted truncate max-w-[210px]">
                      {item.meta}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
