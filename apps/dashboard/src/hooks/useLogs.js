import { useState, useRef, useCallback, useEffect, startTransition } from 'react';
import { useEventSource } from './useEventSource';

const MAX_LOG_LINES = 2500;

export function useLogs({ slug, mode = 'runtime', releaseId = null }) {
  const [lines, setLines] = useState([]);
  const [isPaused, setIsPaused] = useState(false);
  const nextIdRef = useRef(1);

  const isBuildMode = mode === 'build' && Boolean(releaseId);
  const url = isBuildMode
    ? `/api/releases/${releaseId}/build-logs`
    : slug
    ? `/api/apps/${slug}/logs?tail=150`
    : null;

  useEffect(() => {
    nextIdRef.current = 1;
    setLines([]);
  }, [url]);

  const appendText = useCallback((rawText) => {
    if (!rawText) return;
    const splitLines = String(rawText).split(/\r?\n/);
    const incoming = [];
    for (const text of splitLines) {
      if (text.length === 0) continue;
      incoming.push({ id: nextIdRef.current++, text });
    }
    if (incoming.length === 0) return;

    startTransition(() => {
      setLines((prev) => {
        const merged = [...prev, ...incoming];
        return merged.length > MAX_LOG_LINES ? merged.slice(merged.length - MAX_LOG_LINES) : merged;
      });
    });
  }, []);

  const handleMessage = useCallback(
    (payload) => {
      if (typeof payload === 'string') {
        appendText(payload);
      } else if (payload?.log) {
        appendText(payload.log);
      } else if (payload?.message) {
        appendText(payload.message);
      }
    },
    [appendText]
  );

  const handleDone = useCallback(
    (payload) => {
      if (payload?.status) {
        appendText(`[Pushr Builder] Build finished (${payload.status})${payload.image ? ` -> ${payload.image}` : ''}`);
      }
    },
    [appendText]
  );

  const { connectionState, errorMessage } = useEventSource({
    url,
    enabled: Boolean(url),
    paused: isPaused,
    autoReconnect: !isBuildMode,
    onMessage: handleMessage,
    onDone: handleDone,
  });

  const togglePause = useCallback(() => setIsPaused((p) => !p), []);
  const clearLines = useCallback(() => setLines([]), []);

  return {
    lines,
    connectionState,
    errorMessage,
    isPaused,
    togglePause,
    clearLines,
  };
}
