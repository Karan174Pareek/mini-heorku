import React from 'react';

const STATUS_MAP = {
  deployed: { label: 'Live', dotClass: 'bg-sem-success', textClass: 'text-sem-success', borderClass: 'border-sem-success/30' },
  deploying: { label: 'Deploying', dotClass: 'bg-sem-warn animate-pulse', textClass: 'text-sem-warn', borderClass: 'border-sem-warn/35' },
  building: { label: 'Building', dotClass: 'bg-sem-warn animate-pulse', textClass: 'text-sem-warn', borderClass: 'border-sem-warn/35' },
  queued: { label: 'Queued', dotClass: 'bg-sem-info animate-pulse', textClass: 'text-sem-info', borderClass: 'border-sem-info/35' },
  failed: { label: 'Failed', dotClass: 'bg-sem-error', textClass: 'text-sem-error', borderClass: 'border-sem-error/35' },
  pending: { label: 'Pending', dotClass: 'bg-ink-muted', textClass: 'text-ink-secondary', borderClass: 'border-hairline-strong' },
};

export default function StatusBadge({ status }) {
  const cfg = STATUS_MAP[status] || STATUS_MAP.pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono font-medium rounded-sm border bg-inset ${cfg.borderClass} ${cfg.textClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dotClass}`} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

const LIFECYCLE_MAP = {
  current: { label: 'current', textClass: 'text-sem-success', borderClass: 'border-sem-success/40', bgClass: 'bg-sem-success/10' },
  superseded: { label: 'superseded', textClass: 'text-ink-muted', borderClass: 'border-hairline', bgClass: 'bg-elevated' },
  failed: { label: 'failed', textClass: 'text-sem-error', borderClass: 'border-sem-error/40', bgClass: 'bg-sem-error/10' },
  pending: { label: 'pending', textClass: 'text-sem-warn', borderClass: 'border-sem-warn/40', bgClass: 'bg-sem-warn/10' },
};

export function LifecycleBadge({ lifecycle }) {
  const cfg = LIFECYCLE_MAP[lifecycle] || LIFECYCLE_MAP.pending;
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono font-medium rounded-sm border ${cfg.borderClass} ${cfg.bgClass} ${cfg.textClass}`}
    >
      {cfg.label}
    </span>
  );
}
