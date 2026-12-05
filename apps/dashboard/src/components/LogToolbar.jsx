import React from 'react';
import { Pause, Play, ArrowDown, Search, Copy, Check, Download, Trash2 } from 'lucide-react';
import { getShortSha } from '../lib/format';

const STATE_BADGES = {
  connected: { label: 'connected', dot: 'bg-sem-success', text: 'text-sem-success' },
  connecting: { label: 'connecting', dot: 'bg-sem-warn animate-pulse', text: 'text-sem-warn' },
  reconnecting: { label: 'reconnecting', dot: 'bg-sem-warn animate-pulse', text: 'text-sem-warn' },
  closed: { label: 'closed', dot: 'bg-ink-muted', text: 'text-ink-muted' },
  idle: { label: 'idle', dot: 'bg-ink-muted', text: 'text-ink-muted' },
};

export default function LogToolbar({
  mode,
  onModeChange,
  releases,
  selectedReleaseId,
  onSelectRelease,
  connectionState,
  searchTerm,
  onSearchChange,
  isPaused,
  onTogglePause,
  autoFollow,
  onToggleFollow,
  copied,
  onCopy,
  onDownload,
  onClear,
}) {
  const badge = STATE_BADGES[connectionState] || {
    label: connectionState,
    dot: 'bg-ink-muted',
    text: 'text-ink-muted',
  };

  return (
    <div className="px-3.5 py-2.5 border-b border-hairline bg-elevated flex flex-wrap items-center justify-between gap-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded bg-inset border border-hairline p-0.5">
          <button
            type="button"
            onClick={() => onModeChange('runtime')}
            className={`px-2.5 py-1 rounded-sm text-[11px] font-mono transition-colors cursor-pointer ${
              mode === 'runtime' ? 'bg-surface text-ink border border-hairline' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Runtime Logs
          </button>
          <button
            type="button"
            onClick={() => onModeChange('build')}
            className={`px-2.5 py-1 rounded-sm text-[11px] font-mono transition-colors cursor-pointer ${
              mode === 'build' ? 'bg-surface text-ink border border-hairline' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Build Logs
          </button>
        </div>

        {mode === 'build' && releases.length > 0 && (
          <select
            aria-label="Select release build log"
            value={selectedReleaseId}
            onChange={(e) => onSelectRelease(e.target.value)}
            className="px-2 py-1 bg-inset border border-hairline rounded text-[11px] font-mono text-ink focus:outline-none focus:border-accent"
          >
            {releases.map((rel) => (
              <option key={rel._id} value={rel._id}>
                {getShortSha(rel)} · {rel.status} · v{rel.configVersion || 1}
              </option>
            ))}
          </select>
        )}

        <span
          data-testid="sse-connection-state"
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-inset border border-hairline font-mono text-[11px] ${badge.text}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />
          <span>{badge.label}</span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <div className="relative">
          <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Filter logs"
            placeholder="Filter..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-7 pr-2 py-1 bg-inset border border-hairline rounded text-[11px] font-mono text-ink placeholder-ink-muted focus:outline-none focus:border-accent w-32 sm:w-44"
          />
        </div>

        <button
          type="button"
          onClick={onTogglePause}
          className={`px-2 py-1 rounded border text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer ${
            isPaused
              ? 'bg-sem-warn/15 border-sem-warn/40 text-sem-warn'
              : 'bg-inset border-hairline hover:border-hairline-strong text-ink-secondary hover:text-ink'
          }`}
        >
          {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          <span>{isPaused ? 'Resume' : 'Pause'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleFollow}
          className={`px-2 py-1 rounded border text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer ${
            autoFollow
              ? 'bg-accent-subtle border-accent/40 text-accent'
              : 'bg-inset border-hairline text-ink-muted hover:text-ink'
          }`}
        >
          <ArrowDown className="w-3 h-3" />
          <span>Follow</span>
        </button>

        <button
          type="button"
          onClick={onCopy}
          aria-label="Copy logs"
          className="p-1.5 rounded bg-inset border border-hairline hover:border-hairline-strong text-ink-secondary hover:text-ink cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-sem-success" /> : <Copy className="w-3 h-3" />}
        </button>

        <button
          type="button"
          onClick={onDownload}
          aria-label="Download logs"
          className="p-1.5 rounded bg-inset border border-hairline hover:border-hairline-strong text-ink-secondary hover:text-ink cursor-pointer"
        >
          <Download className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={onClear}
          className="px-2 py-1 rounded bg-inset border border-hairline hover:border-hairline-strong text-[11px] font-mono text-ink-secondary hover:text-ink inline-flex items-center gap-1 cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
          <span>Clear</span>
        </button>
      </div>
    </div>
  );
}
