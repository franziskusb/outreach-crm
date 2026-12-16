'use client';
import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

/** Read and patch query params without a server request, scrolling or history entries. */
export function useUrlState() {
  const params = useSearchParams();
  const update = useCallback((patch: Record<string, string | null>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    // Next.js syncs useSearchParams with the native history API.
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);
  }, []);
  return [params, update] as const;
}
