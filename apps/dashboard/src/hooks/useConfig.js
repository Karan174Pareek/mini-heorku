import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';

export function useConfig(slug) {
  const [keys, setKeys] = useState([]);
  const [configVersion, setConfigVersion] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchConfig = useCallback(
    async (signal, silent = false) => {
      if (!slug) return;
      if (!silent) setLoading(true);
      setError('');
      try {
        const data = await api.get(`/api/apps/${slug}/config`, { signal });
        setKeys(Array.isArray(data?.keys) ? data.keys : []);
        setConfigVersion(data?.configVersion || 1);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Failed to load configuration');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [slug]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchConfig(controller.signal, false);
    return () => controller.abort();
  }, [fetchConfig]);

  const applyChanges = useCallback(
    async ({ updates = {}, deletions = [] }) => {
      let lastResult = null;
      if (Object.keys(updates).length > 0) {
        lastResult = await api.put(`/api/apps/${slug}/config`, { envVars: updates });
      }
      for (const key of deletions) {
        lastResult = await api.del(`/api/apps/${slug}/config/${encodeURIComponent(key)}`);
      }
      await fetchConfig(undefined, true);
      return lastResult;
    },
    [slug, fetchConfig]
  );

  const reload = useCallback(() => fetchConfig(undefined, false), [fetchConfig]);

  return { keys, configVersion, loading, error, applyChanges, reload };
}
