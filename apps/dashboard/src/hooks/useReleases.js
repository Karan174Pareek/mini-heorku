import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import { usePolling } from './usePolling';

export function useReleases(slug) {
  const [app, setApp] = useState(null);
  const [releases, setReleases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchData = useCallback(
    async (signal, silent = false) => {
      if (!slug) return;
      if (!silent) setLoading(true);
      setError('');
      try {
        const [appData, relData] = await Promise.all([
          api.get(`/api/apps/${slug}`, { signal }),
          api.get(`/api/apps/${slug}/releases`, { signal }),
        ]);
        setApp(appData);
        setReleases(Array.isArray(relData) ? relData : []);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || `Failed to load '${slug}'`);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [slug]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchData(controller.signal, false);
    return () => controller.abort();
  }, [fetchData]);

  const hasInFlight =
    app?.deployStatus === 'deploying' ||
    releases.some((r) => ['queued', 'building'].includes(r.status) || r.deployStatus === 'deploying');

  usePolling(() => fetchData(undefined, true), 3000, hasInFlight);

  const rollback = useCallback(
    async (releaseId) => {
      const result = await api.post(`/api/apps/${slug}/releases/${releaseId}/rollback`);
      await fetchData(undefined, true);
      return result;
    },
    [slug, fetchData]
  );

  const reload = useCallback(() => fetchData(undefined, false), [fetchData]);

  return { app, releases, loading, error, reload, rollback };
}
