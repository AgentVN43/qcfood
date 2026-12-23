import { useEffect } from 'react';

/** Runs `refresh` when the network comes back, so a saved copy does not linger. */
export function useOnReconnect(refresh: () => void): void {
  useEffect(() => {
    window.addEventListener('online', refresh);
    return () => window.removeEventListener('online', refresh);
  }, [refresh]);
}
