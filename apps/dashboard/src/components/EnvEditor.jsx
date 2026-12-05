import React, { useState, useMemo, useCallback } from 'react';
import { Plus, AlertCircle, Save } from 'lucide-react';
import { EnvTableSkeleton } from './Skeletons';
import EnvRow, { EnvMobileRow } from './EnvRow';

export default function EnvEditor({ slug, keys = [], configVersion = 1, loading = false, onSave, onToast }) {
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');
  const [stagedAdds, setStagedAdds] = useState({});
  const [stagedRemovals, setStagedRemovals] = useState(() => new Set());
  const [revealedKeys, setRevealedKeys] = useState(() => new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const rows = useMemo(() => {
    const mergedKeys = new Set([...keys, ...Object.keys(stagedAdds)]);
    return Array.from(mergedKeys).map((k) => {
      const hasStagedValue = Object.prototype.hasOwnProperty.call(stagedAdds, k);
      return {
        key: k,
        isExisting: keys.includes(k),
        hasStagedValue,
        stagedValue: hasStagedValue ? stagedAdds[k] : '',
        isMarkedRemoved: stagedRemovals.has(k),
      };
    });
  }, [keys, stagedAdds, stagedRemovals]);

  const pendingChangeCount = Object.keys(stagedAdds).length + stagedRemovals.size;
  const nextVersion = configVersion + 1;

  const toggleReveal = useCallback((key) => {
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const handleStageAdd = (e) => {
    e.preventDefault();
    const cleanKey = newKey.trim().toUpperCase();
    if (!cleanKey || !newVal) return;
    setError('');
    setStagedAdds((prev) => ({ ...prev, [cleanKey]: newVal }));
    setStagedRemovals((prev) => {
      const next = new Set(prev);
      next.delete(cleanKey);
      return next;
    });
    setNewKey('');
    setNewVal('');
  };

  const handleRemoveRow = useCallback((row) => {
    if (!row.isExisting) {
      setStagedAdds((prev) => {
        const copy = { ...prev };
        delete copy[row.key];
        return copy;
      });
      return;
    }
    setStagedRemovals((prev) => {
      const next = new Set(prev);
      if (next.has(row.key)) next.delete(row.key);
      else next.add(row.key);
      return next;
    });
  }, []);

  const handleDiscard = () => {
    setStagedAdds({});
    setStagedRemovals(new Set());
    setError('');
  };

  const handleCommitChanges = async () => {
    if (pendingChangeCount === 0) return;
    setSaving(true);
    setError('');
    try {
      await onSave({
        updates: stagedAdds,
        deletions: Array.from(stagedRemovals),
      });
      setStagedAdds({});
      setStagedRemovals(new Set());
      onToast?.(`Saved config v${nextVersion}`, 'success');
    } catch (err) {
      setError(err.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <EnvTableSkeleton />;

  return (
    <div className="space-y-4" data-testid="env-editor">
      <div className="panel-surface rounded-md p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Environment Variables · Active Secret{' '}
              <code className="font-mono text-accent">{slug}-env-v{configVersion}</code>
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Existing secret values remain encrypted on the server. Stage edits below and save to create a new immutable secret version.
            </p>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-sm bg-inset border border-hairline text-ink-secondary tabular-nums">
            {rows.filter((r) => !r.isMarkedRemoved).length} active keys
          </span>
        </div>

        {error && (
          <div role="alert" className="p-2.5 bg-sem-error/10 border border-sem-error/35 rounded text-xs font-mono text-sem-error flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleStageAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            aria-label="Variable key"
            placeholder="KEY (e.g. PORT)"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value.toUpperCase())}
            className="sm:col-span-5 px-3 py-2 bg-inset border border-hairline rounded text-xs font-mono text-ink placeholder-ink-muted focus:outline-none focus:border-accent uppercase"
          />
          <input
            type="password"
            required
            aria-label="Variable value"
            placeholder="VALUE"
            value={newVal}
            onChange={(e) => setNewVal(e.target.value)}
            className="sm:col-span-5 px-3 py-2 bg-inset border border-hairline rounded text-xs font-mono text-ink placeholder-ink-muted focus:outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={!newKey.trim() || !newVal}
            className="sm:col-span-2 px-3 py-2 bg-elevated hover:bg-canvas border border-hairline-strong hover:border-accent text-ink text-xs font-medium rounded transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Row</span>
          </button>
        </form>
      </div>

      <div className="panel-surface rounded-md overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-ink-muted font-mono">
            No environment variables configured in {slug}-env-v{configVersion}.
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-hairline bg-elevated text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 px-4">Key</th>
                    <th className="py-2.5 px-4">Value</th>
                    <th className="py-2.5 px-4">State</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline font-mono">
                  {rows.map((row) => (
                    <EnvRow
                      key={row.key}
                      row={row}
                      configVersion={configVersion}
                      isRevealed={revealedKeys.has(row.key)}
                      onToggleReveal={toggleReveal}
                      onRemove={handleRemoveRow}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Env Rows (< md) */}
            <div className="md:hidden divide-y divide-hairline font-mono text-xs">
              {rows.map((row) => (
                <EnvMobileRow
                  key={row.key}
                  row={row}
                  configVersion={configVersion}
                  isRevealed={revealedKeys.has(row.key)}
                  onToggleReveal={toggleReveal}
                  onRemove={handleRemoveRow}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {pendingChangeCount > 0 && (
        <div
          data-testid="unsaved-env-bar"
          className="sticky bottom-4 z-20 p-3.5 rounded-md bg-elevated border border-sem-warn/50 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="text-xs">
            <span className="font-semibold text-ink">
              {pendingChangeCount} unsaved {pendingChangeCount === 1 ? 'change' : 'changes'}
            </span>
            <span className="text-ink-secondary ml-2 font-mono">
              — Saving will create release v{nextVersion}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDiscard}
              disabled={saving}
              className="px-3 py-1.5 rounded bg-surface border border-hairline hover:border-hairline-strong text-xs text-ink-secondary hover:text-ink cursor-pointer"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={handleCommitChanges}
              disabled={saving}
              className="px-3.5 py-1.5 rounded bg-accent hover:bg-accent-hover text-accent-fg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Applying...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
