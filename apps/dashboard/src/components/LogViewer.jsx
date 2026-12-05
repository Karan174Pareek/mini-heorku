import React, { useState, useEffect, useRef, useMemo } from 'react';
import LogToolbar from './LogToolbar';
import { useLogs } from '../hooks/useLogs';
import { parseAnsiSegments } from '../lib/format';

const ROW_HEIGHT = 20;
const VIRTUALIZE_THRESHOLD = 250;
const OVERSCAN = 20;

const TONE_CLASS = {
  default: 'text-ink',
  muted: 'text-ink-muted',
  success: 'text-sem-success',
  warn: 'text-sem-warn',
  error: 'text-sem-error',
  info: 'text-sem-info',
  accent: 'text-accent',
};

export default function LogViewer({ slug, releases = [], initialMode = 'runtime', initialReleaseId = null, onToast }) {
  const [mode, setMode] = useState(initialMode);
  const [selectedReleaseId, setSelectedReleaseId] = useState(
    () => initialReleaseId || releases[0]?._id || ''
  );
  const [autoFollow, setAutoFollow] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [copied, setCopied] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(520);

  const containerRef = useRef(null);

  useEffect(() => {
    if (initialMode) setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialReleaseId) {
      setSelectedReleaseId(initialReleaseId);
    } else if (!selectedReleaseId && releases.length > 0) {
      setSelectedReleaseId(releases[0]._id);
    }
  }, [initialReleaseId, releases, selectedReleaseId]);

  const { lines, connectionState, errorMessage, isPaused, togglePause, clearLines } = useLogs({
    slug,
    mode,
    releaseId: selectedReleaseId,
  });

  const filteredLines = useMemo(() => {
    if (!searchTerm.trim()) return lines;
    const q = searchTerm.toLowerCase();
    return lines.filter((entry) => entry.text.toLowerCase().includes(q));
  }, [lines, searchTerm]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const updateHeight = () => setViewportHeight(el.clientHeight || 520);
    updateHeight();
    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, []);

  useEffect(() => {
    if (autoFollow && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [filteredLines.length, autoFollow]);

  const handleCopy = () => {
    navigator.clipboard.writeText(filteredLines.map((l) => l.text).join('\n'));
    setCopied(true);
    onToast?.('Copied log lines', 'info');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([filteredLines.map((l) => l.text).join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-${mode}-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shouldVirtualize = filteredLines.length > VIRTUALIZE_THRESHOLD;
  const startIndex = shouldVirtualize ? Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN) : 0;
  const visibleCount = shouldVirtualize ? Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN * 2 : filteredLines.length;
  const endIndex = shouldVirtualize ? Math.min(filteredLines.length, startIndex + visibleCount) : filteredLines.length;
  const visibleRows = filteredLines.slice(startIndex, endIndex);
  const topPad = shouldVirtualize ? startIndex * ROW_HEIGHT : 0;
  const bottomPad = shouldVirtualize ? Math.max(0, (filteredLines.length - endIndex) * ROW_HEIGHT) : 0;

  return (
    <div className="panel-surface rounded-md overflow-hidden flex flex-col h-[580px]" data-testid="log-viewer">
      <LogToolbar
        mode={mode}
        onModeChange={setMode}
        releases={releases}
        selectedReleaseId={selectedReleaseId}
        onSelectRelease={setSelectedReleaseId}
        connectionState={connectionState}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        isPaused={isPaused}
        onTogglePause={togglePause}
        autoFollow={autoFollow}
        onToggleFollow={() => setAutoFollow((v) => !v)}
        copied={copied}
        onCopy={handleCopy}
        onDownload={handleDownload}
        onClear={clearLines}
      />

      {errorMessage && (
        <div role="alert" className="px-3.5 py-1.5 bg-sem-error/10 border-b border-sem-error/30 text-[11px] font-mono text-sem-error">
          SSE error: {errorMessage}
        </div>
      )}

      <div
        ref={containerRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className="flex-1 overflow-y-auto bg-inset p-3 font-mono text-[11px] leading-5 select-text"
      >
        {filteredLines.length === 0 ? (
          <div className="py-10 text-center text-xs text-ink-muted font-mono">
            {mode === 'build' && !selectedReleaseId
              ? 'No releases available to inspect build logs.'
              : searchTerm
              ? `No lines match "${searchTerm}".`
              : connectionState === 'connected'
              ? 'Stream connected. Waiting for log lines...'
              : 'No log output received yet.'}
          </div>
        ) : (
          <div style={{ paddingTop: topPad, paddingBottom: bottomPad }}>
            {visibleRows.map((entry, idx) => {
              const lineNo = startIndex + idx + 1;
              const segments = parseAnsiSegments(entry.text);
              return (
                <div
                  key={entry.id}
                  className="flex gap-3 px-1.5 hover:bg-elevated/60 rounded-sm"
                  style={shouldVirtualize ? { minHeight: `${ROW_HEIGHT}px` } : undefined}
                >
                  <span className="w-9 shrink-0 text-right text-ink-muted/70 select-none tabular-nums">
                    {lineNo}
                  </span>
                  <span className="whitespace-pre-wrap break-all flex-1">
                    {segments.map((seg, sIdx) => (
                      <span
                        key={sIdx}
                        className={`${TONE_CLASS[seg.tone] || 'text-ink'} ${seg.bold ? 'font-semibold' : ''}`}
                      >
                        {seg.text}
                      </span>
                    ))}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
