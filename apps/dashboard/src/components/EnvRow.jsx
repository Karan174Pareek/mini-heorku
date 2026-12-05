import React, { memo } from 'react';
import { Eye, EyeOff, Trash2, RotateCcw } from 'lucide-react';

const EnvRow = memo(function EnvRow({ row, configVersion, isRevealed, onToggleReveal, onRemove }) {
  return (
    <tr className={row.isMarkedRemoved ? 'bg-sem-error/5 opacity-70' : 'hover:bg-elevated/40'}>
      <td className={`py-2.5 px-4 font-semibold ${row.isMarkedRemoved ? 'line-through text-ink-muted' : 'text-ink'}`}>
        {row.key}
      </td>
      <td className="py-2.5 px-4 text-ink-secondary">
        {row.hasStagedValue ? (
          <span>{isRevealed ? row.stagedValue : '••••••••••••'}</span>
        ) : (
          <span>
            {isRevealed
              ? 'Stored encrypted in cluster (enter new value above to overwrite)'
              : '••••••••••••'}
          </span>
        )}
      </td>
      <td className="py-2.5 px-4">
        {row.isMarkedRemoved ? (
          <span className="text-sem-error">staged removal</span>
        ) : row.hasStagedValue ? (
          <span className="text-sem-warn">staged</span>
        ) : (
          <span className="text-ink-muted">v{configVersion}</span>
        )}
      </td>
      <td className="py-2.5 px-4 text-right">
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleReveal(row.key)}
            aria-label={isRevealed ? `Mask ${row.key}` : `Reveal ${row.key}`}
            className="p-1.5 rounded bg-inset border border-hairline hover:border-hairline-strong text-ink-secondary hover:text-ink cursor-pointer"
            title={isRevealed ? 'Hide value' : 'Reveal value'}
          >
            {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onRemove(row)}
            aria-label={row.isMarkedRemoved ? `Undo remove ${row.key}` : `Remove ${row.key}`}
            className="p-1.5 rounded bg-inset border border-hairline hover:border-sem-error/50 text-ink-secondary hover:text-sem-error cursor-pointer"
            title={row.isMarkedRemoved ? 'Undo removal' : 'Remove variable'}
          >
            {row.isMarkedRemoved ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </td>
    </tr>
  );
});

export const EnvMobileRow = memo(function EnvMobileRow({ row, configVersion, isRevealed, onToggleReveal, onRemove }) {
  return (
    <div className={`p-3.5 space-y-1.5 ${row.isMarkedRemoved ? 'bg-sem-error/5 opacity-70' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`font-semibold truncate ${row.isMarkedRemoved ? 'line-through text-ink-muted' : 'text-ink'}`}>
          {row.key}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-ink-muted">
            {row.isMarkedRemoved ? 'remove' : row.hasStagedValue ? 'staged' : `v${configVersion}`}
          </span>
          <button
            type="button"
            onClick={() => onToggleReveal(row.key)}
            aria-label={isRevealed ? `Mask ${row.key}` : `Reveal ${row.key}`}
            className="p-1 rounded bg-inset border border-hairline text-ink-secondary cursor-pointer"
          >
            {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onRemove(row)}
            aria-label={row.isMarkedRemoved ? `Undo remove ${row.key}` : `Remove ${row.key}`}
            className="p-1 rounded bg-inset border border-hairline text-ink-secondary hover:text-sem-error cursor-pointer"
          >
            {row.isMarkedRemoved ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
      <div className="text-ink-secondary break-all">
        {row.hasStagedValue
          ? isRevealed
            ? row.stagedValue
            : '••••••••••••'
          : isRevealed
          ? 'Stored encrypted in cluster'
          : '••••••••••••'}
      </div>
    </div>
  );
});

export default EnvRow;
