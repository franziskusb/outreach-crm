'use client';
import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** A small string setting in localStorage, validated by `parse`, shared across components. */
export function useLocalSetting<T extends string | boolean>(key: string, fallback: T, parse: (raw: string) => T | null) {
  const raw = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key),
    () => null,
  );
  const value = raw === null ? fallback : (parse(raw) ?? fallback);
  const set = useCallback(
    (next: T) => {
      window.localStorage.setItem(key, String(next));
      listeners.forEach((fn) => fn());
    },
    [key],
  );
  return [value, set] as const;
}
