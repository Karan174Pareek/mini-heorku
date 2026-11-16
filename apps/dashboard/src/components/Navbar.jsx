import React from 'react';
import { Layers, LogOut, Terminal, BookOpen, ExternalLink, ShieldCheck } from 'lucide-react';

export default function Navbar({ user, onLogout }) {
  return (
    <header className="border-b border-slate-800/80 bg-slate-950/70 backdrop-blur-xl sticky top-0 z-30 transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo & Cluster Node Tag */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 via-violet-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-brand-500/25 ring-1 ring-white/10">
            <Layers className="w-5 h-5 text-white" />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-lg tracking-tight text-white bg-clip-text text-transparent bg-gradient-to-r from-white via-slate-100 to-slate-300">
                Pushr
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-400 border border-brand-500/25 font-mono font-medium">
                k3d cluster
              </span>
            </div>
            <span className="text-[10px] text-slate-500 -mt-0.5 font-medium hidden sm:block">
              Kubernetes PaaS Engine
            </span>
          </div>
        </div>

        {/* User Badge, Docs & Logout */}
        <div className="flex items-center gap-3">
          {user && (
            <div className="hidden sm:flex items-center gap-2.5 text-xs text-slate-300 bg-slate-900/80 px-3.5 py-1.5 rounded-xl border border-slate-800 shadow-inner">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="font-mono text-slate-300">{user.email}</span>
            </div>
          )}

          <button
            onClick={onLogout}
            className="px-3 py-1.5 text-slate-400 hover:text-rose-300 hover:bg-rose-950/30 border border-transparent hover:border-rose-900/40 rounded-xl transition-all duration-150 text-xs flex items-center gap-1.5"
            title="Sign out of Pushr Control Plane"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline font-medium">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
