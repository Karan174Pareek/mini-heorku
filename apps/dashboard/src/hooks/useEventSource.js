import { useState, useEffect, useRef } from 'react';
import { getToken } from '../lib/auth';

export function useEventSource({ url, enabled = true, paused = false, onMessage, onDone, autoReconnect = true }) {
  const [connectionState, setConnectionState] = useState(enabled ? 'connecting' : 'idle');
  const [errorMessage, setErrorMessage] = useState('');

  const pausedRef = useRef(paused);
  const onMessageRef = useRef(onMessage);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!enabled || !url) {
      setConnectionState('idle');
      return undefined;
    }

    let isDisposed = false;
    let activeController = null;
    let retryTimer = null;
    let attempt = 0;

    const connect = async () => {
      if (isDisposed) return;
      activeController = new AbortController();
      setConnectionState(attempt === 0 ? 'connecting' : 'reconnecting');
      setErrorMessage('');

      try {
        const token = getToken();
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: activeController.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status}`);
        }

        attempt = 0;
        setConnectionState('connected');
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let completedNormally = false;

        while (!isDisposed) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';

          for (const block of blocks) {
            let eventName = 'message';
            const dataParts = [];
            for (const line of block.split('\n')) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataParts.push(line.slice(5).trim());
              }
            }
            if (dataParts.length === 0) continue;

            let parsed = dataParts.join('\n');
            try {
              parsed = JSON.parse(parsed);
            } catch {
              // keep raw string
            }

            if (eventName === 'done') {
              completedNormally = true;
              onDoneRef.current?.(parsed);
            } else if (!pausedRef.current) {
              onMessageRef.current?.(parsed, eventName);
            }
          }
        }

        if (!isDisposed) {
          if (completedNormally || !autoReconnect) {
            setConnectionState('closed');
          } else {
            scheduleReconnect();
          }
        }
      } catch (err) {
        if (!isDisposed && err.name !== 'AbortError') {
          setErrorMessage(err.message);
          if (autoReconnect) {
            scheduleReconnect();
          } else {
            setConnectionState('closed');
          }
        }
      }
    };

    const scheduleReconnect = () => {
      if (isDisposed) return;
      attempt += 1;
      const delayMs = Math.min(10000, 1000 * Math.pow(2, Math.min(attempt - 1, 3)));
      setConnectionState('reconnecting');
      retryTimer = setTimeout(connect, delayMs);
    };

    connect();

    return () => {
      isDisposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (activeController) activeController.abort();
    };
  }, [url, enabled, autoReconnect]);

  return { connectionState, errorMessage };
}
