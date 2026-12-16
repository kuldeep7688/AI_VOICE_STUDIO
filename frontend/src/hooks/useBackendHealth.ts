import { useCallback, useEffect, useState } from 'react';
import { checkHealth } from '../lib/api';

export type Health = 'checking' | 'online' | 'offline';

/** Polls GET /api/health so the UI can say when the backend is down. */
export function useBackendHealth(intervalMs = 15000) {
  const [health, setHealth] = useState<Health>('checking');

  const recheck = useCallback(async () => {
    setHealth(await checkHealth() ? 'online' : 'offline');
  }, []);

  useEffect(() => {
    recheck();
    const id = setInterval(recheck, intervalMs);
    return () => clearInterval(id);
  }, [recheck, intervalMs]);

  return { health, recheck };
}
