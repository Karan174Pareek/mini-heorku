import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import { usePolling } from './usePolling';

export function useApps() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchApps = useCallback(async (signal, silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await api.get('/api/apps', { signal });
      setApps(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message || 'Unable to fetch applications');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchApps(controller.signal, false);
    return () => controller.abort();
  }, [fetchApps]);

  const hasDeploying = apps.some((a) => a.deployStatus === 'deploying');
  usePolling(() => fetchApps(undefined, true), 4000, hasDeploying);

  const reload = useCallback(() => fetchApps(undefined, false), [fetchApps]);

  return { apps, loading, error, reload };
}
