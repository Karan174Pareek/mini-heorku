import React, { useEffect } from 'react';
import { Check, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ message, type = 'success', onClose, duration = 3500 }) {
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  const toneMap = {
    success: { icon: Check, color: 'text-sem-success', border: 'border-sem-success/40' },
    error: { icon: AlertCircle, color: 'text-sem-error', border: 'border-sem-error/40' },
    info: { icon: Info, color: 'text-sem-info', border: 'border-sem-info/40' },
  };
  const cfg = toneMap[type] || toneMap.info;
  const Icon = cfg.icon;

  return (
    <div role="status" aria-live="polite" className="fixed bottom-4 right-4 z-50 max-w-sm">
      <div className={`flex items-center gap-2.5 px-3.5 py-2.5 bg-surface border ${cfg.border} rounded text-xs text-ink`}>
        <Icon className={`w-3.5 h-3.5 shrink-0 ${cfg.color}`} />
        <span className="flex-1">{message}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="text-ink-muted hover:text-ink p-0.5 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
