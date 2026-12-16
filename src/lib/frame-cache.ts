export type CachedFrame<T> = { url: string; check: T; used: number };

/**
 * Adds or refreshes a frame and drops the least recently used one above the limit.
 * Entries keep their position: moving an iframe in the DOM would reload it.
 */
export function keepFrame<T>(frames: readonly CachedFrame<T>[], url: string, check: T, limit: number): CachedFrame<T>[] {
  const used = Math.max(0, ...frames.map((f) => f.used)) + 1;
  if (frames.some((f) => f.url === url)) return frames.map((f) => (f.url === url ? { ...f, used } : f));
  const next = [...frames, { url, check, used }];
  if (next.length <= limit) return next;
  const oldest = Math.min(...next.map((f) => f.used));
  return next.filter((f) => f.used !== oldest);
}
